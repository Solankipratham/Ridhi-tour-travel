// ---------------------------------------------------------------------------
// send-trip-reminder — admin-only branded reminder for ground/trip bookings.
// The recipient comes from the stored trip booking. A trip_notifications row
// records the attempt for the existing ground-booking admin UI.
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { isServiceCaller, requireAdmin, serviceClient, type AuthContext } from '../_shared/auth.ts';
import { finalizeEmailLog, queueEmailLog } from '../_shared/email-delivery.ts';
import { getSiteUrl, getSupportEmail, renderEmail, sendRenderedEmail } from '../_shared/email.ts';
import { parseOrThrow, sendTripReminderSchema, ValidationError } from '../_shared/validation.ts';
import { rateLimit, clientKey } from '../_shared/ratelimit.ts';
import { logger } from '../_shared/log.ts';
import type { EmailLine } from '../_shared/email-templates.ts';

const SCOPE = 'send-trip-reminder';

interface TripBookingRow {
  id: string;
  booking_ref: string;
  user_id: string | null;
  customer_name: string;
  email: string | null;
  phone: string;
  pickup_location: string;
  drop_location: string;
  travel_date: string;
  travel_time: string;
  passengers: number;
  status: string;
  vehicles?: { name?: string; registration_number?: string } | null;
  drivers?: { name?: string; phone?: string } | null;
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const origin = req.headers.get('Origin');
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405, origin, 'method_not_allowed');
  }

  const rl = rateLimit(clientKey(req, SCOPE), { limit: 20, windowMs: 60_000 });
  if (!rl.allowed) {
    return jsonResponse(
      { error: 'Too many requests', code: 'rate_limited', retryAfter: rl.retryAfterSeconds },
      429,
      origin,
      { 'Retry-After': String(rl.retryAfterSeconds) },
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const input = parseOrThrow(sendTripReminderSchema, body ?? {});
    const isService = await isServiceCaller(req);
    let actor: AuthContext | null = null;
    if (!isService) actor = await requireAdmin(req, { allow: ['admin', 'super_admin'] });
    if (input.force && !isService && actor?.role !== 'admin' && actor?.role !== 'super_admin') {
      return errorResponse('Insufficient permissions', 403, origin, 'insufficient_permissions');
    }

    const supabase = serviceClient();
    const { data: rawTrip, error: tripError } = await supabase
      .from('trip_bookings')
      .select('id,booking_ref,user_id,customer_name,email,phone,pickup_location,drop_location,travel_date,travel_time,passengers,status,vehicles(name,registration_number),drivers(name,phone)')
      .eq('id', input.bookingId)
      .maybeSingle();

    if (tripError || !rawTrip) {
      return errorResponse('Trip booking not found', 404, origin, 'booking_not_found');
    }
    const trip = rawTrip as unknown as TripBookingRow;

    const recipient = String(trip.email ?? '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(recipient)) {
      return errorResponse('Trip booking has no valid email address', 409, origin, 'missing_recipient');
    }

    const lines: EmailLine[] = [
      { label: 'Booking reference', value: trip.booking_ref },
      { label: 'Customer', value: trip.customer_name },
      { label: 'Pickup', value: trip.pickup_location || 'To be confirmed' },
      { label: 'Drop', value: trip.drop_location || 'To be confirmed' },
      { label: 'Travel date', value: trip.travel_date },
      { label: 'Travel time', value: trip.travel_time || 'To be confirmed' },
      { label: 'Passengers', value: String(trip.passengers) },
    ];
    if (trip.vehicles?.name) lines.push({ label: 'Vehicle', value: trip.vehicles.name });
    if (trip.drivers?.name) lines.push({ label: 'Driver', value: trip.drivers.name });

    const rendered = renderEmail('trip_reminder', {
      name: trip.customer_name,
      lines,
      message: input.message,
      siteUrl: getSiteUrl(),
      supportEmail: getSupportEmail(),
    });

    const queued = await queueEmailLog(supabase, {
      recipientEmail: recipient,
      recipientUserId: trip.user_id,
      emailType: 'trip_reminder',
      subject: `${trip.booking_ref} — ${rendered.subject}`,
      relatedTripBookingId: trip.id,
      dedupeKey: input.force ? null : `trip-reminder:${trip.id}:${trip.travel_date}`,
      metadata: { booking_ref: trip.booking_ref },
    });

    if (queued.duplicate) {
      return jsonResponse({ ok: true, duplicate: true }, 200, origin);
    }

    const result = await sendRenderedEmail({
      to: recipient,
      rendered: { ...rendered, subject: `${trip.booking_ref} — ${rendered.subject}` },
      tag: 'trip_reminder',
      fromKind: 'booking',
      idempotencyKey: queued.id ?? undefined,
    });

    await finalizeEmailLog(supabase, {
      logId: queued.id,
      ok: result.ok,
      providerMessageId: result.id ?? null,
      error: result.error ?? null,
      recipientUserId: trip.user_id,
      emailType: 'trip_reminder',
      relatedTripBookingId: trip.id,
    });

    await supabase.from('trip_notifications').insert({
      booking_id: trip.id,
      channel: 'email',
      template: 'trip_reminder',
      recipient,
      message: rendered.text.slice(0, 4000),
      status: result.ok ? 'sent' : 'failed',
      created_by: actor?.user.id ?? null,
    });

    if (!result.ok) {
      return errorResponse('Trip reminder could not be delivered', 502, origin, 'email_delivery_failed');
    }

    return jsonResponse({ ok: true, id: result.id ?? null }, 200, origin);
  } catch (error) {
    if (error instanceof ValidationError) {
      return errorResponse('Invalid request', 400, origin, 'validation_error');
    }
    const status = (error as { status?: number }).status ?? 500;
    const message = status === 401 ? 'Authentication required' : status === 403 ? 'Insufficient permissions' : 'Unable to send trip reminder';
    if (status >= 500) logger.error(SCOPE, 'unexpected_error', { status });
    return errorResponse(message, status, origin, 'request_failed');
  }
});
