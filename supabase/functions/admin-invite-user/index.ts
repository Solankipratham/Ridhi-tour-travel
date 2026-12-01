// ---------------------------------------------------------------------------
// admin-invite-user — admin-only invitation of new users via Supabase Auth.
//
// Security:
//   * JWT verified, role read from the database (requireAdmin)
//   * strict Zod schema (.strict() rejects unknown fields)
//   * the invite link redirects to the /accept-invitation page only
//   * NO role is ever assigned here — user_roles stays database-assigned
//     (see 0007_admin_bootstrap.sql); this function only creates the user
//   * the invite is audit-logged and mirrored into email_delivery_logs
//   * no token/OTP is logged anywhere
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAdmin, AuthError, serviceClient } from '../_shared/auth.ts';
import { parseOrThrow, adminInviteUserSchema, ValidationError } from '../_shared/validation.ts';
import { queueEmailLog, finalizeEmailLog } from '../_shared/email-delivery.ts';
import { recordActivity } from '../_shared/activity.ts';
import { getSiteUrl, renderEmail, sendRenderedEmail } from '../_shared/email.ts';
import { logger } from '../_shared/log.ts';

const SCOPE = 'admin-invite-user';

interface InviteResult {
  userId: string;
  email: string;
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;
  const origin = req.headers.get('Origin');

  if (req.method !== 'POST') return errorResponse('Method not allowed', 405, origin);

  try {
    const ctx = await requireAdmin(req, { allow: ['admin', 'super_admin'] });

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return errorResponse('Malformed JSON', 400, origin, 'malformed_json');
    }
    const input = parseOrThrow(adminInviteUserSchema, body);

    const svc = serviceClient();
    const siteUrl = getSiteUrl();
    const redirect = `${siteUrl}/accept-invitation`;

    // Supabase Auth creates the user and emails the invite link itself
    // (native SMTP path). We never generate tokens here.
    const { data, error } = await svc.auth.admin.inviteUserByEmail(input.email, {
      emailRedirectTo: redirect,
      data: {
        full_name: input.fullName || undefined,
        invited_by: ctx.user.id,
        signup_source: 'admin_invite',
      },
    });

    if (error || !data.user) {
      const code = String(error?.code ?? '').toLowerCase();
      const message = String(error?.message ?? '').toLowerCase();
      if (
        code === 'email_exists' ||
        code === 'user_already_exists' ||
        message.includes('already exists') ||
        message.includes('already registered')
      ) {
        return errorResponse('An account with this email already exists.', 409, origin, 'duplicate_email');
      }
      if (code === 'over_email_send_rate_limit' || message.includes('rate limit')) {
        return errorResponse('Too many invites sent. Please wait a minute and retry.', 429, origin, 'rate_limited');
      }
      logger.error(SCOPE, 'invite failed', { code: code || null });
      return errorResponse('Unable to send the invitation. Please try again.', 502, origin, 'invite_failed');
    }

    const invited: InviteResult = { userId: data.user.id, email: input.email };

    // --- email delivery log (Supabase Auth performed the actual send) ---
    const rendered = renderEmail('invite', {
      name: input.fullName || undefined,
      siteUrl,
      message: input.message || undefined,
      cta: { label: 'Accept invitation', href: redirect },
    });
    const queued = await queueEmailLog(svc, {
      recipientEmail: invited.email,
      recipientUserId: invited.userId,
      emailType: 'invite',
      subject: rendered.subject,
      dedupeKey: `invite:${invited.userId}`,
      metadata: { action: 'invite', invitedBy: ctx.user.id },
    });
    // The provider (Supabase Auth SMTP) accepted the send request.
    await finalizeEmailLog(svc, {
      logId: queued.id,
      ok: true,
      recipientUserId: invited.userId,
      emailType: 'invite',
      error: null,
    });

    // --- activity timeline ---
    await recordActivity(svc, {
      userId: invited.userId,
      eventType: 'invite_sent',
      title: 'Invitation sent',
      description: `An administrator invited ${invited.email} to join Riddhi Tour & Travels.`,
      metadata: { invitedBy: ctx.role },
    });

    // --- admin audit trail ---
    await svc.from('audit_logs').insert({
      actor_id: ctx.user.id,
      actor_role: ctx.role,
      action: 'user.invited',
      entity_type: 'user',
      entity_id: invited.userId,
      metadata: { email: invited.email },
    });

    logger.info(SCOPE, 'invite sent', { userId: invited.userId });
    return jsonResponse({ ok: true, userId: invited.userId, email: invited.email }, 201, origin);
  } catch (err) {
    if (err instanceof ValidationError) {
      return errorResponse(err.issues[0] ?? 'Validation failed', 400, origin, 'validation_failed');
    }
    if (err instanceof AuthError) {
      return errorResponse(err.message, err.status, origin, 'unauthorized');
    }
    logger.error(SCOPE, 'unhandled error', { err: (err as Error).message });
    return errorResponse('Something went wrong', 500, origin, 'internal_error');
  }
});
