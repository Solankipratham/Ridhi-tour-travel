// ---------------------------------------------------------------------------
// send-welcome-email — sends the branded welcome message after successful
// signup OTP verification. The recipient is always the authenticated user's
// own Supabase email; callers cannot supply an arbitrary address.
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireUser, serviceClient } from '../_shared/auth.ts';
import { finalizeEmailLog, queueEmailLog } from '../_shared/email-delivery.ts';
import { getSiteUrl, getSupportEmail, renderEmail, sendRenderedEmail } from '../_shared/email.ts';
import { invokeInternal } from '../_shared/internal-invoke.ts';
import { parseOrThrow, sendWelcomeEmailSchema, ValidationError } from '../_shared/validation.ts';
import { logger } from '../_shared/log.ts';

const SCOPE = 'send-welcome-email';

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const origin = req.headers.get('Origin');
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405, origin, 'method_not_allowed');
  }

  try {
    const body = await req.json().catch(() => ({}));
    const input = parseOrThrow(sendWelcomeEmailSchema, body ?? {});
    const ctx = await requireUser(req);

    if (!ctx.user.email) {
      return errorResponse('Account email unavailable', 409, origin, 'missing_email');
    }

    const supabase = serviceClient();
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name, email_verified')
      .eq('id', ctx.user.id)
      .maybeSingle();

    if (!profile?.email_verified && !ctx.user.email_confirmed_at) {
      return errorResponse('Email is not verified yet', 409, origin, 'email_unverified');
    }

    const name = input.name || String(profile?.full_name ?? '').trim() || undefined;
    const rendered = renderEmail('welcome', {
      name,
      siteUrl: getSiteUrl(),
      supportEmail: getSupportEmail(),
    });

    const queued = await queueEmailLog(supabase, {
      recipientEmail: ctx.user.email,
      recipientUserId: ctx.user.id,
      emailType: 'welcome',
      subject: rendered.subject,
      dedupeKey: `welcome:${ctx.user.id}`,
      metadata: { source: 'signup_verification' },
    });

    if (queued.duplicate) {
      return jsonResponse({ ok: true, duplicate: true }, 200, origin);
    }

    const result = await sendRenderedEmail({
      to: ctx.user.email,
      rendered,
      tag: 'welcome',
      idempotencyKey: queued.id ?? undefined,
    });

    await finalizeEmailLog(supabase, {
      logId: queued.id,
      ok: result.ok,
      providerMessageId: result.id ?? null,
      error: result.error ?? null,
      recipientUserId: ctx.user.id,
      emailType: 'welcome',
    });

    if (!result.ok) {
      return errorResponse('Welcome email could not be delivered', 502, origin, 'email_delivery_failed');
    }

    // Admin alert is best-effort; a failure here must not fail account setup.
    await invokeInternal('send-admin-notification', {
      eventType: 'admin_new_user',
      userId: ctx.user.id,
    });

    return jsonResponse({ ok: true, id: result.id ?? null }, 200, origin);
  } catch (error) {
    const status = error instanceof ValidationError ? 400 : (error as { status?: number }).status ?? 500;
    const message = status === 401 ? 'Authentication required' : status === 403 ? 'Insufficient permissions' : 'Unable to send welcome email';
    if (status >= 500) logger.error(SCOPE, 'unexpected_error', { status });
    return errorResponse(message, status, origin, status === 400 ? 'validation_error' : 'request_failed');
  }
});
