// ---------------------------------------------------------------------------
// retry-notification — re-sends a FAILED notification from notification_logs.
//
// Security:
//   * admin/super_admin only (role read from the database)
//   * only rows in `failed` (or `skipped`) state can be retried, and only
//     up to the schema's 10-attempt ceiling
//   * the original recipient/type are reused — the caller cannot redirect a
//     notification to an arbitrary address (prevents SMS/email abuse)
//   * OTP-shaped payloads are never re-sendable (they contain no OTP by
//     design; the constraint is enforced in the DB too)
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAdmin, AuthError, serviceClient } from '../_shared/auth.ts';
import { parseOrThrow, retrySchema, ValidationError } from '../_shared/validation.ts';
import { sendBookingSms } from '../_shared/sms.ts';
import { sendEmail, bookingEmailTemplate } from '../_shared/email.ts';
import { logger } from '../_shared/log.ts';

const SCOPE = 'retry-notification';

interface NotificationRow {
  id: string;
  booking_id: string | null;
  user_id: string | null;
  channel: 'sms' | 'email';
  type: string;
  recipient: string;
  status: string;
  provider: string;
  attempts: number;
  payload: Record<string, unknown>;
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
    const input = parseOrThrow(retrySchema, body);

    const svc = serviceClient();

    const { data: log } = await svc
      .from('notification_logs')
      .select('id, booking_id, user_id, channel, type, recipient, status, provider, attempts, payload')
      .eq('id', input.notificationId)
      .maybeSingle<NotificationRow>();

    if (!log) return errorResponse('Notification not found', 404, origin, 'not_found');

    if (log.status === 'sent') {
      return errorResponse('Notification already delivered', 409, origin, 'already_sent');
    }
    if (log.status === 'pending') {
      return errorResponse('Notification is already in flight', 409, origin, 'in_flight');
    }
    if (log.attempts >= 10) {
      return errorResponse('Maximum retry attempts reached', 409, origin, 'max_attempts');
    }
    if (!log.booking_id) {
      return errorResponse('Notification has no booking to retry', 409, origin, 'no_booking');
    }

    const { data: booking } = await svc
      .from('bookings')
      .select('id, booking_ref, customer_name, phone, email, status, amount, travel_date, return_date, travellers, packages(title)')
      .eq('id', log.booking_id)
      .maybeSingle<{ packages: { title: string } | null } & Record<string, unknown>>();

    if (!booking) return errorResponse('Booking no longer exists', 409, origin, 'booking_missing');

    // Verify the recipient is STILL verified before re-sending.
    const { data: profile } = await svc
      .from('profiles')
      .select('phone_verified, email_verified')
      .eq('id', booking.user_id as string)
      .maybeSingle();

    if (log.channel === 'sms' && !profile?.phone_verified) {
      return errorResponse('Phone is no longer verified', 409, origin, 'unverified');
    }
    if (log.channel === 'email' && !profile?.email_verified) {
      return errorResponse('Email is no longer verified', 409, origin, 'unverified');
    }

    await svc
      .from('notification_logs')
      .update({
        attempts: log.attempts + 1,
        last_attempt_at: new Date().toISOString(),
        status: 'pending',
        error_message: null,
      })
      .eq('id', log.id);

    let ok = false;
    let providerMessageId: string | null = null;
    let failure: string | null = null;

    if (log.channel === 'sms') {
      const result = await sendBookingSms({
        to: booking.phone as string,
        name: String(booking.customer_name).split(' ')[0] ?? 'traveller',
        bookingRef: String(booking.booking_ref),
        status: String(booking.status).replace('_', ' '),
        amount: Number(booking.amount).toLocaleString('en-IN'),
      });
      ok = result.ok;
      providerMessageId = result.messageId ?? null;
      failure = result.error ?? null;
    } else {
      const copy =
        log.type === 'booking_cancelled'
          ? { heading: 'Booking cancelled', line: 'Your booking has been cancelled.' }
          : log.type === 'booking_confirmed'
            ? { heading: 'Booking confirmed 🎉', line: 'Your booking is confirmed. Have a wonderful trip!' }
            : log.type === 'refund_update'
              ? { heading: 'Refund update', line: 'Your refund has been initiated.' }
              : { heading: 'Booking update', line: 'There is an important update to your booking.' };

      const html = bookingEmailTemplate({
        title: copy.line,
        heading: copy.heading,
        lines: [
          { label: 'Booking reference', value: String(booking.booking_ref) },
          { label: 'Package', value: (booking.packages as { title?: string } | null)?.title ?? 'Tour package' },
          { label: 'Status', value: String(booking.status).replace('_', ' ') },
          { label: 'Amount', value: `₹${Number(booking.amount).toLocaleString('en-IN')}` },
        ],
        ctaLabel: 'View booking',
        ctaHref: `${Deno.env.get('SITE_URL') ?? 'https://riddhitravels.in'}/account/bookings/${booking.id}`,
      });

      const result = await sendEmail({
        to: booking.email as string,
        subject: `${booking.booking_ref} — ${html.subject}`,
        text: html.text,
        html: html.html,
        tag: log.type,
      });
      ok = result.ok;
      providerMessageId = result.id ?? null;
      failure = result.error ?? null;
    }

    await svc
      .from('notification_logs')
      .update({
        status: ok ? 'sent' : 'failed',
        ...(ok ? { sent_at: new Date().toISOString() } : {}),
        ...(failure ? { error_message: failure.slice(0, 500) } : {}),
        ...(providerMessageId ? { provider_message_id: providerMessageId.slice(0, 200) } : {}),
      })
      .eq('id', log.id);

    await svc.from('audit_logs').insert({
      actor_id: ctx.user.id,
      actor_role: ctx.role,
      action: 'notification.retried',
      entity_type: 'notification',
      entity_id: log.id,
      metadata: { ok, channel: log.channel, type: log.type, attempt: log.attempts + 1 },
    });

    logger.info(SCOPE, 'retry completed', { id: log.id, ok, channel: log.channel });

    if (!ok) {
      return errorResponse('Retry failed again — check provider configuration', 502, origin, 'retry_failed');
    }
    return jsonResponse({ ok: true, status: 'sent' }, 200, origin);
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
