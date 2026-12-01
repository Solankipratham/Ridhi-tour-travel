// ---------------------------------------------------------------------------
// send-auth-email — Supabase Auth `send-email` HTTP hook receiver.
//
// Supabase Auth still generates, stores and verifies the OTP. This function
// only delivers the exact code through Resend using the branded template
// system. The request is authenticated with Standard Webhooks signatures and
// no OTP/token is ever written to a database log or console log.
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { verifyEmailHook } from '../_shared/webhook.ts';
import { serviceClient } from '../_shared/auth.ts';
import {
  finalizeEmailLog,
  queueEmailLog,
} from '../_shared/email-delivery.ts';
import { recordActivity } from '../_shared/activity.ts';
import { getSiteUrl, getSupportEmail, renderEmail, sendRenderedEmail } from '../_shared/email.ts';
import { rateLimit, clientKey } from '../_shared/ratelimit.ts';
import { authEmailActionSchema } from '../_shared/validation.ts';
import { sha256Hex } from '../_shared/crypto.ts';
import { logger } from '../_shared/log.ts';
import {
  buildAuthMessage,
  buildDeliveries,
  SECURITY_ACTIVITY,
  SECURITY_MESSAGES,
  selectAuthTemplate,
} from './delivery.ts';

const SCOPE = 'send-auth-email';

interface HookUser {
  id?: string;
  email?: string;
  new_email?: string;
  user_metadata?: Record<string, unknown>;
}

interface HookEmailData {
  token?: string;
  token_new?: string;
  token_hash?: string;
  token_hash_new?: string;
  email_action_type?: string;
  redirect_to?: string;
  site_url?: string;
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const origin = req.headers.get('Origin');
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405, origin, 'method_not_allowed');
  }

  const ipLimit = rateLimit(clientKey(req, SCOPE), { limit: 30, windowMs: 60_000 });
  if (!ipLimit.allowed) {
    return jsonResponse(
      { error: 'Too many requests', code: 'rate_limited', retryAfter: ipLimit.retryAfterSeconds },
      429,
      origin,
      { 'Retry-After': String(ipLimit.retryAfterSeconds) },
    );
  }

  const rawBody = await req.text();
  if (!verifyEmailHook(req, rawBody)) {
    logger.warn(SCOPE, 'rejected: invalid hook signature');
    return errorResponse('Unauthorized', 401, origin, 'invalid_signature');
  }

  let payload: { user?: HookUser; email_data?: HookEmailData };
  try {
    payload = JSON.parse(rawBody) as { user?: HookUser; email_data?: HookEmailData };
  } catch {
    return errorResponse('Malformed payload', 400, origin, 'malformed_payload');
  }

  const user = payload.user ?? {};
  const emailData = payload.email_data ?? {};
  const actionResult = authEmailActionSchema.safeParse(emailData.email_action_type);
  if (!actionResult.success) {
    return errorResponse('Unsupported email action', 400, origin, 'unsupported_action');
  }
  const action = actionResult.data;
  const userId = typeof user.id === 'string' && /^[0-9a-f-]{36}$/i.test(user.id) ? user.id : null;
  const name = String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? '').slice(0, 120);

  const siteUrl = getSiteUrl();
  const cleanSiteUrl = siteUrl.replace(/\/$/, '');
  // Verify endpoint origin: project URL when the site URL is the project
  // itself, otherwise the runtime SUPABASE_URL (same rule as before).
  const verifyOrigin = cleanSiteUrl.includes('supabase.co')
    ? `${cleanSiteUrl}/auth/v1/verify`
    : `${(Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '')}/auth/v1/verify`;

  const built = buildDeliveries({
    action,
    currentEmail: String(user.email ?? ''),
    newEmail: String(user.new_email ?? ''),
    token: String(emailData.token ?? ''),
    newToken: String(emailData.token_new ?? ''),
    tokenHash: String(emailData.token_hash ?? ''),
    redirectTo: String(emailData.redirect_to ?? '') || `${siteUrl}/verify-otp`,
    verifyOrigin,
    userId,
    name,
  });
  if (!built.ok) {
    return errorResponse('Malformed payload', 400, origin, built.code);
  }
  const deliveries = built.deliveries;

  const recipientLimit = rateLimit(
    `send-auth-email:recipient:${await sha256Hex(deliveries[0]!.to)}`,
    { limit: 5, windowMs: 600_000 },
  );
  if (!recipientLimit.allowed) {
    return jsonResponse(
      { error: 'Too many requests', code: 'rate_limited', retryAfter: recipientLimit.retryAfterSeconds },
      429,
      origin,
      { 'Retry-After': String(recipientLimit.retryAfterSeconds) },
    );
  }

  const supabase = serviceClient();
  let delivered = 0;

  for (const delivery of deliveries) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(delivery.to)) continue;

    const isSecurityNotice = delivery.action.endsWith('_notification');
    const isLinkFlow = Boolean(delivery.link) &&
      (delivery.action === 'invite' || delivery.action === 'magiclink');

    // Template + log type selection per action (pure logic in delivery.ts).
    const { templateKey, emailType } = selectAuthTemplate(delivery.action, Boolean(delivery.link));

    const rendered = renderEmail(templateKey, {
      name: delivery.name,
      ...(delivery.otp ? { otp: delivery.otp } : {}),
      siteUrl: emailData.site_url || getSiteUrl(),
      supportEmail: getSupportEmail(),
      ...(delivery.link
        ? { cta: { label: delivery.action === 'invite' ? 'Accept invitation' : 'Sign in securely', href: delivery.link } }
        : {}),
      message: buildAuthMessage(delivery.action, { security: isSecurityNotice, link: isLinkFlow }),
    });

    // Minute-sized dedupe key contains no OTP/token/hash. It only suppresses
    // hook retries for the same action within the same minute.
    const minute = new Date().toISOString().slice(0, 16);
    const queued = await queueEmailLog(supabase, {
      recipientEmail: delivery.to,
      recipientUserId: delivery.userId,
      emailType,
      subject: rendered.subject,
      dedupeKey: `auth:${delivery.action}:${delivery.userId ?? 'anon'}:${minute}`,
      metadata: { action: delivery.action },
    });

    if (queued.duplicate) {
      delivered++;
      continue;
    }

    const result = await sendRenderedEmail({
      to: delivery.to,
      rendered,
      tag: `auth-${delivery.action}`,
      idempotencyKey: queued.id ?? undefined,
    });

    await finalizeEmailLog(supabase, {
      logId: queued.id,
      ok: result.ok,
      providerMessageId: result.id ?? null,
      error: result.error ?? null,
      recipientUserId: delivery.userId,
      emailType,
    });

    if (delivery.userId) {
      if (isSecurityNotice) {
        // Mirror the security fact into the user's own activity timeline.
        const mapped = SECURITY_ACTIVITY[delivery.action];
        if (mapped) {
          await recordActivity(supabase, {
            userId: delivery.userId,
            eventType: mapped.event,
            title: mapped.title,
            description: SECURITY_MESSAGES[delivery.action],
            metadata: { action: delivery.action },
          });
        }
      } else if (isLinkFlow) {
        await recordActivity(supabase, {
          userId: delivery.userId,
          eventType: 'otp_sent',
          title: delivery.action === 'invite' ? 'Invitation email sent' : 'Sign-in link emailed',
          description: delivery.action === 'invite'
            ? 'An invitation email was sent to the invited address.'
            : 'A one-time sign-in link was emailed.',
          metadata: { action: delivery.action },
        });
      } else {
        await recordActivity(supabase, {
          userId: delivery.userId,
          eventType: 'otp_sent',
          title: 'Verification code sent',
          description: `A verification code was emailed for ${delivery.action.replaceAll('_', ' ')}.`,
          metadata: { action: delivery.action },
        });
      }
    }

    if (result.ok) delivered++;
  }

  if (delivered === 0) {
    return errorResponse('Email delivery failed', 502, origin, 'email_delivery_failed');
  }

  return jsonResponse({ ok: true, delivered }, 200, origin);
});
