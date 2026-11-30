// ---------------------------------------------------------------------------
// send-booking-notification — sends booking emails/SMS through the customer's
// verified contact methods and their notification preference.
//
// Rules:
//   * only VERIFIED phone/email addresses are ever contacted
//   * preference: 'sms' | 'email' | 'both'
//   * every attempt is written to notification_logs (no OTPs ever stored)
//   * duplicate sends for the same (booking, type, channel) are skipped
//     unless `force` is passed by an admin caller
//   * callable by: verify-payment / webhook (service key) or a logged-in
//     customer for their OWN booking / an admin
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireUser, AuthError, serviceClient } from '../_shared/auth.ts';
import { parseOrThrow, notifySchema, ValidationError } from '../_shared/validation.ts';
import { sendBookingSms } from '../_shared/sms.ts';
import { sendEmail, bookingEmailTemplate, escapeHtml } from '../_shared/email.ts';
import { rateLimit, clientKey } from '../_shared/ratelimit.ts';
import { logger } from '../_shared/log.ts';

const SCOPE = 'send-booking-notification';

interface BookingRow {
  id: string;
  booking_ref: string;
  user_id: string;
  customer_name: string;
  phone: string;
  email: string;
  status: string;
  amount: number;
  travel_date: string;
  return_date: string;
  travellers: number;
  pickup_location: string;
  package_title?: string;
}

interface ProfileRow {
  notification_pref: 'sms' | 'email' | 'both';
  phone_verified: boolean;
  email_verified: boolean;
}

const TYPE_COPY: Record<string, { heading: string; line: (b: BookingRow) => string }> = {
  booking_received: {
    heading: 'Booking received',
    line: () => 'We have received your booking request. Complete the payment to confirm your seat.',
  },
  payment_successful: {
    heading: 'Payment received',
    line: () => 'Your payment was received successfully. We are confirming your booking now.',
  },
  booking_confirmed: {
    heading: 'Booking confirmed 🎉',
    line: () => 'Your booking is confirmed. Have a wonderful trip!',
  },
  booking_cancelled: {
    heading: 'Booking cancelled',
    line: () => 'Your booking has been cancelled. Any applicable refund will be processed shortly.',
  },
  payment_receipt: {
    heading: 'Payment receipt',
    line: () => 'Attached is the receipt for your payment. Keep it for your records.',
  },
  refund_update: {
    heading: 'Refund update',
    line: () => 'Your refund has been initiated. It usually settles within 5-7 working days.',
  },
  booking_update: {
    heading: 'Booking update',
    line: () => 'There is an important update to your booking. Please check your account.',
  },
};

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;
  const origin = req.headers.get('Origin');

  if (req.method !== 'POST') return errorResponse('Method not allowed', 405, origin);

  const rl = rateLimit(clientKey(req, 'notify'), { limit: 20, windowMs: 60_000 });
  if (!rl.allowed) {
    return jsonResponse(
      { error: 'Too many requests', code: 'rate_limited', retryAfter: rl.retryAfterSeconds },
      429,
      origin,
      { 'Retry-After': String(rl.retryAfterSeconds) },
    );
  }

  try {
    // --- authorize: service key (internal) OR customer (own booking) OR admin ---
    const authHeader = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const isServiceKey =
      authHeader.length > 0 && authHeader === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    let callerRole: string = 'service_role';
    if (!isServiceKey) {
      const ctx = await requireUser(req);
      callerRole = ctx.role;
      // Ownership is enforced after loading the booking below.
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return errorResponse('Malformed JSON', 400, origin, 'malformed_json');
    }
    const input = parseOrThrow(notifySchema, body);

    const svc = serviceClient();

    const { data: booking, error: bookingError } = await svc
      .from('bookings')
      .select(
        'id, booking_ref, user_id, customer_name, phone, email, status, amount, travel_date, return_date, travellers, pickup_location, packages(title)',
      )
      .eq('id', input.bookingId)
      .maybeSingle<BookingRow & { packages: { title: string } | null }>();

    if (bookingError || !booking) {
      return errorResponse('Booking not found', 404, origin, 'not_found');
    }

    // IDOR guard: customers may only notify about their own bookings.
    if (!isServiceKey && callerRole === 'customer' && booking.user_id !== (await currentUid(req))) {
      return errorResponse('Booking not found', 404, origin, 'not_found');
    }

    const { data: profile } = await svc
      .from('profiles')
      .select('notification_pref, phone_verified, email_verified')
      .eq('id', booking.user_id)
      .maybeSingle<ProfileRow>();

    const pref = profile?.notification_pref ?? 'both';
    const channels: Array<'sms' | 'email'> =
      pref === 'both' ? ['sms', 'email'] : pref === 'sms' ? ['sms'] : ['email'];

    const copy = TYPE_COPY[input.type] ?? TYPE_COPY.booking_update;
    const siteUrl = Deno.env.get('SITE_URL') ?? 'https://riddhitravels.in';
    const packageTitle =
      (booking.packages as { title?: string } | null)?.title ?? 'your tour package';

    const results: Record<string, string> = {};

    for (const channel of channels) {
      // --- skip when the identity is not verified ---
      if (channel === 'sms' && !profile?.phone_verified) {
        await recordLog(svc, {
          bookingId: booking.id,
          userId: booking.user_id,
          channel,
          type: input.type,
          recipient: maskPhone(booking.phone),
          status: 'skipped',
          provider: 'fast2sms',
          error: 'phone_not_verified',
        });
        results.sms = 'skipped_unverified';
        continue;
      }
      if (channel === 'email' && !profile?.email_verified) {
        await recordLog(svc, {
          bookingId: booking.id,
          userId: booking.user_id,
          channel,
          type: input.type,
          recipient: maskEmail(booking.email),
          status: 'skipped',
          provider: 'resend',
          error: 'email_not_verified',
        });
        results.email = 'skipped_unverified';
        continue;
      }

      // --- duplicate suppression ---
      if (!input.force) {
        const { data: prior } = await svc
          .from('notification_logs')
          .select('id, status')
          .eq('booking_id', booking.id)
          .eq('type', input.type)
          .eq('channel', channel)
          .in('status', ['sent', 'pending'])
          .limit(1)
          .maybeSingle();

        if (prior) {
          results[channel] = 'duplicate_skipped';
          continue;
        }
      }

      // --- send ---
      const logId = await recordLog(svc, {
        bookingId: booking.id,
        userId: booking.user_id,
        channel,
        type: input.type,
        recipient: channel === 'sms' ? maskPhone(booking.phone) : maskEmail(booking.email),
        status: 'pending',
        provider: channel === 'sms' ? 'fast2sms' : 'resend',
      });

      const statusLabel = booking.status.replace('_', ' ');

      if (channel === 'sms') {
        const result = await sendBookingSms({
          to: booking.phone,
          name: booking.customer_name.split(' ')[0] ?? 'traveller',
          bookingRef: booking.booking_ref,
          status: statusLabel,
          amount: Number(booking.amount).toLocaleString('en-IN'),
        });
        await finalizeLog(svc, logId, result.ok, result.error ?? null, result.messageId ?? null);
        results.sms = result.ok ? 'sent' : 'failed';
      } else {
        const html = bookingEmailTemplate({
          title: copy.line(booking as BookingRow),
          heading: copy.heading,
          lines: [
            { label: 'Booking reference', value: booking.booking_ref },
            { label: 'Package', value: packageTitle },
            { label: 'Travel dates', value: `${fmt(booking.travel_date)} → ${fmt(booking.return_date)}` },
            { label: 'Travellers', value: String(booking.travellers) },
            { label: 'Amount', value: `₹${Number(booking.amount).toLocaleString('en-IN')}` },
            { label: 'Status', value: statusLabel },
          ],
          ctaLabel: 'View booking',
          ctaHref: `${siteUrl}/account/bookings/${booking.id}`,
        });
        const result = await sendEmail({
          to: booking.email,
          subject: `${booking.booking_ref} — ${html.subject}`,
          text: html.text,
          html: html.html,
          tag: input.type,
        });
        await finalizeLog(svc, logId, result.ok, result.error ?? null, result.id ?? null);
        results.email = result.ok ? 'sent' : 'failed';
      }
    }

    logger.info(SCOPE, 'notification processed', { ref: booking.booking_ref, type: input.type, results });
    return jsonResponse({ ok: true, results }, 200, origin);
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

// --- helpers -------------------------------------------------------------

async function currentUid(req: Request): Promise<string | null> {
  const authHeader = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!authHeader) return null;
  const { createClient } = await import('npm:@supabase/supabase-js@2');
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: `Bearer ${authHeader}` } },
    auth: { persistSession: false },
  });
  const { data } = await client.auth.getUser();
  return data.user?.id ?? null;
}

type Db = ReturnType<typeof serviceClient>;

async function recordLog(
  svc: Db,
  input: {
    bookingId: string;
    userId: string;
    channel: 'sms' | 'email';
    type: string;
    recipient: string;
    status: 'pending' | 'skipped';
    provider: string;
    error?: string;
  },
): Promise<string | null> {
  const { data, error } = await svc
    .from('notification_logs')
    .insert({
      booking_id: input.bookingId,
      user_id: input.userId,
      channel: input.channel,
      type: input.type,
      recipient: input.recipient,
      status: input.status,
      provider: input.provider,
      attempts: 1,
      last_attempt_at: new Date().toISOString(),
      ...(input.error ? { error_message: input.error } : {}),
    })
    .select('id')
    .single();

  if (error) {
    logger.error(SCOPE, 'failed to write notification log', { err: error.message });
    return null;
  }
  return data.id as string;
}

async function finalizeLog(
  svc: Db,
  logId: string | null,
  ok: boolean,
  error: string | null,
  providerMessageId: string | null,
): Promise<void> {
  if (!logId) return;
  await svc
    .from('notification_logs')
    .update({
      status: ok ? 'sent' : 'failed',
      ...(ok ? { sent_at: new Date().toISOString() } : {}),
      ...(error ? { error_message: error.slice(0, 500) } : {}),
      ...(providerMessageId ? { provider_message_id: providerMessageId.slice(0, 200) } : {}),
    })
    .eq('id', logId);
}

function maskPhone(p: string): string {
  const digits = p.replace(/\D/g, '');
  return digits.length >= 10 ? `+91*****${digits.slice(-4)}` : '***';
}

function maskEmail(e: string): string {
  const [user, domain] = e.split('@');
  if (!user || !domain) return '***';
  return `${user.slice(0, 2)}***@${domain}`;
}

function fmt(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// escapeHtml re-exported for templates that need extra interpolation safety.
export { escapeHtml };
