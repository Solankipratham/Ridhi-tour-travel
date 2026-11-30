// ---------------------------------------------------------------------------
// send-booking-email — branded, email-only delivery for package bookings.
// Recipients are always derived from the stored booking; callers can never
// supply an arbitrary email address.
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { isServiceCaller, requireUser, serviceClient, type AuthContext } from '../_shared/auth.ts';
import { finalizeEmailLog, queueEmailLog } from '../_shared/email-delivery.ts';
import { getSiteUrl, getSupportEmail, renderEmail, sendRenderedEmail } from '../_shared/email.ts';
import { invokeInternal } from '../_shared/internal-invoke.ts';
import {
  parseOrThrow,
  sendBookingEmailSchema,
  ValidationError,
} from '../_shared/validation.ts';
import { rateLimit, clientKey } from '../_shared/ratelimit.ts';
import { sha256Hex } from '../_shared/crypto.ts';
import { logger } from '../_shared/log.ts';
import type { EmailLine } from '../_shared/email-templates.ts';

const SCOPE = 'send-booking-email';

interface BookingRow {
  id: string;
  user_id: string | null;
  booking_ref: string;
  customer_name: string;
  email: string | null;
  travel_date: string;
  return_date: string | null;
  travellers: number;
  amount: number;
  currency: string;
  status: string;
  packages?: { title?: string } | null;
  destinations?: { name?: string } | null;
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: currency || 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const origin = req.headers.get('Origin');
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405, origin, 'method_not_allowed');
  }

  const rl = rateLimit(clientKey(req, SCOPE), { limit: 30, windowMs: 60_000 });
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
    const input = parseOrThrow(sendBookingEmailSchema, body ?? {});
    const isService = await isServiceCaller(req);
    const publicTripRequest =
      input.bookingSource === 'trip' && input.eventType === 'booking_request_received';
    let ctx: AuthContext | null = null;
    // Trip enquiries are public submissions; the recipient still comes from
    // the stored booking and duplicate sends are suppressed by dedupe_key.
    if (!isService && !publicTripRequest) ctx = await requireUser(req);

    const supabase = serviceClient();

    // Ground/trip bookings live in a separate table and are always treated as
    // enquiries until an admin confirms them.
    if (input.bookingSource === 'trip') {
      const { data: rawTrip, error: tripError } = await supabase
        .from('trip_bookings')
        .select('id,user_id,booking_ref,customer_name,email,phone,pickup_location,drop_location,travel_date,travel_time,passengers,estimated_amount,final_quotation,status,vehicles(name),drivers(name)')
        .eq('id', input.bookingId)
        .maybeSingle();

      if (tripError || !rawTrip) {
        return errorResponse('Booking not found', 404, origin, 'booking_not_found');
      }
      const trip = rawTrip as {
        id: string;
        user_id: string | null;
        booking_ref: string;
        customer_name: string;
        email: string | null;
        phone: string;
        pickup_location: string;
        drop_location: string;
        travel_date: string;
        travel_time: string;
        passengers: number;
        estimated_amount: number | null;
        final_quotation: number | null;
        status: string;
        vehicles?: { name?: string } | null;
        drivers?: { name?: string } | null;
      };

      const privileged = isService || ctx?.role === 'admin' || ctx?.role === 'super_admin';
      if (!privileged && trip.user_id !== ctx?.user.id) {
        return errorResponse('Insufficient permissions', 403, origin, 'insufficient_permissions');
      }
      if (input.force && !privileged) {
        return errorResponse('Insufficient permissions', 403, origin, 'insufficient_permissions');
      }

      const tripRecipient = String(trip.email ?? '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(tripRecipient)) {
        return errorResponse('Booking has no valid email address', 409, origin, 'missing_recipient');
      }

      const tripRecipientLimit = rateLimit(
        `send-booking-email:recipient:${(await sha256Hex(tripRecipient)).slice(0, 32)}`,
        { limit: 5, windowMs: 600_000 },
      );
      if (!tripRecipientLimit.allowed) {
        return jsonResponse(
          { error: 'Too many requests', code: 'rate_limited', retryAfter: tripRecipientLimit.retryAfterSeconds },
          429,
          origin,
          { 'Retry-After': String(tripRecipientLimit.retryAfterSeconds) },
        );
      }

      const tripLines: EmailLine[] = [
        { label: 'Booking reference', value: trip.booking_ref },
        { label: 'Trip', value: `${trip.pickup_location || 'Pickup'} → ${trip.drop_location || 'Drop'}` },
        { label: 'Travel date', value: formatDate(trip.travel_date) },
        { label: 'Travel time', value: trip.travel_time || 'To be confirmed' },
        { label: 'Passengers', value: String(trip.passengers) },
        { label: 'Estimated amount', value: trip.final_quotation != null ? formatMoney(Number(trip.final_quotation), 'INR') : trip.estimated_amount != null ? formatMoney(Number(trip.estimated_amount), 'INR') : 'To be quoted' },
        { label: 'Status', value: trip.status.replaceAll('_', ' ') },
      ];
      if (trip.vehicles?.name) tripLines.push({ label: 'Vehicle', value: trip.vehicles.name });
      if (trip.drivers?.name) tripLines.push({ label: 'Driver', value: trip.drivers.name });

      const tripRendered = renderEmail(input.eventType, {
        name: trip.customer_name,
        lines: tripLines,
        siteUrl: getSiteUrl(),
        supportEmail: getSupportEmail(),
      });
      const tripQueued = await queueEmailLog(supabase, {
        recipientEmail: tripRecipient,
        recipientUserId: trip.user_id,
        emailType: input.eventType,
        subject: `${trip.booking_ref} — ${tripRendered.subject}`,
        relatedTripBookingId: trip.id,
        dedupeKey: input.force ? null : `booking:${input.eventType}:trip:${trip.id}:${input.eventId ?? 'once'}`,
        metadata: { booking_ref: trip.booking_ref, booking_source: 'trip' },
      });

      if (tripQueued.duplicate) {
        return jsonResponse({ ok: true, duplicate: true }, 200, origin);
      }

      const tripResult = await sendRenderedEmail({
        to: tripRecipient,
        rendered: { ...tripRendered, subject: `${trip.booking_ref} — ${tripRendered.subject}` },
        tag: input.eventType,
        fromKind: 'booking',
        idempotencyKey: tripQueued.id ?? undefined,
      });

      await finalizeEmailLog(supabase, {
        logId: tripQueued.id,
        ok: tripResult.ok,
        providerMessageId: tripResult.id ?? null,
        error: tripResult.error ?? null,
        recipientUserId: trip.user_id,
        emailType: input.eventType,
        relatedTripBookingId: trip.id,
      });

      if (!tripResult.ok) {
        return errorResponse('Booking email could not be delivered', 502, origin, 'email_delivery_failed');
      }

      if (input.eventType === 'booking_request_received') {
        await invokeInternal('send-admin-notification', {
          eventType: 'admin_new_booking',
          tripBookingId: trip.id,
        });
      }

      return jsonResponse({ ok: true, id: tripResult.id ?? null }, 200, origin);
    }

    const { data: rawBooking, error: bookingError } = await supabase
      .from('bookings')
      .select('id,user_id,booking_ref,customer_name,email,travel_date,return_date,travellers,amount,currency,status,packages(title),destinations(name)')
      .eq('id', input.bookingId)
      .maybeSingle();

    if (bookingError || !rawBooking) {
      return errorResponse('Booking not found', 404, origin, 'booking_not_found');
    }
    const booking = rawBooking as unknown as BookingRow;

    const isPrivileged = isService || ctx?.role === 'admin' || ctx?.role === 'super_admin';
    if (!isPrivileged && booking.user_id !== ctx?.user.id) {
      return errorResponse('Insufficient permissions', 403, origin, 'insufficient_permissions');
    }
    if (input.force && !isPrivileged) {
      return errorResponse('Insufficient permissions', 403, origin, 'insufficient_permissions');
    }

    const recipient = String(booking.email ?? '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(recipient)) {
      return errorResponse('Booking has no valid email address', 409, origin, 'missing_recipient');
    }

    const recipientLimit = rateLimit(
      `send-booking-email:recipient:${(await sha256Hex(recipient)).slice(0, 32)}`,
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

    const lines: EmailLine[] = [
      { label: 'Booking reference', value: booking.booking_ref },
      { label: 'Package', value: booking.packages?.title ?? 'Custom booking' },
      { label: 'Destination', value: booking.destinations?.name ?? 'To be confirmed' },
      { label: 'Travel date', value: formatDate(booking.travel_date) },
      { label: 'Return date', value: formatDate(booking.return_date) },
      { label: 'Travellers', value: String(booking.travellers) },
      { label: 'Amount', value: formatMoney(Number(booking.amount), booking.currency) },
      { label: 'Status', value: booking.status.replaceAll('_', ' ') },
    ];

    const rendered = renderEmail(input.eventType, {
      name: booking.customer_name,
      lines,
      siteUrl: getSiteUrl(),
      supportEmail: getSupportEmail(),
    });

    const dedupeKey = `booking:${input.eventType}:${booking.id}:${input.eventId ?? 'once'}`;
    const queued = await queueEmailLog(supabase, {
      recipientEmail: recipient,
      recipientUserId: booking.user_id,
      emailType: input.eventType,
      subject: `${booking.booking_ref} — ${rendered.subject}`,
      relatedBookingId: booking.id,
      dedupeKey: input.force ? null : dedupeKey,
      metadata: { booking_ref: booking.booking_ref },
    });

    if (queued.duplicate) {
      return jsonResponse({ ok: true, duplicate: true }, 200, origin);
    }

    const result = await sendRenderedEmail({
      to: recipient,
      rendered: { ...rendered, subject: `${booking.booking_ref} — ${rendered.subject}` },
      tag: input.eventType,
      fromKind: 'booking',
      idempotencyKey: queued.id ?? undefined,
    });

    await finalizeEmailLog(supabase, {
      logId: queued.id,
      ok: result.ok,
      providerMessageId: result.id ?? null,
      error: result.error ?? null,
      recipientUserId: booking.user_id,
      emailType: input.eventType,
      relatedBookingId: booking.id,
    });

    if (!result.ok) {
      return errorResponse('Booking email could not be delivered', 502, origin, 'email_delivery_failed');
    }

    if (input.eventType === 'booking_request_received') {
      await invokeInternal('send-admin-notification', {
        eventType: 'admin_new_booking',
        bookingId: booking.id,
      });
    }

    return jsonResponse({ ok: true, id: result.id ?? null }, 200, origin);
  } catch (error) {
    if (error instanceof ValidationError) {
      return errorResponse('Invalid request', 400, origin, 'validation_error');
    }
    const status = (error as { status?: number }).status ?? 500;
    const message = status === 401 ? 'Authentication required' : status === 403 ? 'Insufficient permissions' : 'Unable to send booking email';
    if (status >= 500) logger.error(SCOPE, 'unexpected_error', { status });
    return errorResponse(message, status, origin, 'request_failed');
  }
});
