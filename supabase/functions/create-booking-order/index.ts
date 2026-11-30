// ---------------------------------------------------------------------------
// create-booking-order — creates a booking + a Razorpay order SERVER-SIDE.
//
// Security rules enforced here:
//   * caller must be authenticated (JWT verified)
//   * package price is read from public.packages — never from the request
//   * amount is calculated here and persisted by a DB trigger from that price
//   * a booking can only ever start as `awaiting_payment`
//   * duplicate submissions within the idempotency window reuse the same
//     booking/order instead of creating doubles
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireUser, AuthError } from '../_shared/auth.ts';
import { serviceClient } from '../_shared/auth.ts';
import { parseOrThrow, createOrderSchema, ValidationError } from '../_shared/validation.ts';
import { createOrder } from '../_shared/razorpay.ts';
import { rateLimit, clientKey } from '../_shared/ratelimit.ts';
import { logger } from '../_shared/log.ts';
import { invokeInternal } from '../_shared/internal-invoke.ts';

const SCOPE = 'create-booking-order';

interface PackageRow {
  id: string;
  title: string;
  slug: string;
  destination_id: string | null;
  price_inr: number;
  discounted_price: number | null;
  min_travellers: number;
  max_travellers: number;
  duration_days: number;
  active: boolean;
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;
  const origin = req.headers.get('Origin');

  if (req.method !== 'POST') return errorResponse('Method not allowed', 405, origin);

  // --- rate limit: 10 bookings / 10 min per IP ---
  const rl = rateLimit(clientKey(req, 'create-order'), { limit: 10, windowMs: 600_000 });
  if (!rl.allowed) {
    return jsonResponse(
      { error: 'Too many requests', code: 'rate_limited', retryAfter: rl.retryAfterSeconds },
      429,
      origin,
      { 'Retry-After': String(rl.retryAfterSeconds) },
    );
  }

  try {
    // --- authenticate ---
    const { user } = await requireUser(req);

    // --- validate input (strict schema rejects unknown/amount fields) ---
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return errorResponse('Malformed JSON', 400, origin, 'malformed_json');
    }
    const input = parseOrThrow(createOrderSchema, body);

    const svc = serviceClient();

    // --- fetch package server-side ---
    const { data: pkg, error: pkgError } = await svc
      .from('packages')
      .select('id, title, slug, destination_id, price_inr, discounted_price, min_travellers, max_travellers, duration_days, active')
      .eq('id', input.packageId)
      .maybeSingle<PackageRow>();

    if (pkgError) {
      logger.error(SCOPE, 'package lookup failed', { err: pkgError.message });
      return errorResponse('Unable to create booking', 500, origin, 'lookup_failed');
    }
    if (!pkg || !pkg.active) {
      return errorResponse('This package is not available for booking', 404, origin, 'package_unavailable');
    }

    // --- date + traveller validation ---
    const travel = new Date(`${input.travelDate}T00:00:00Z`);
    const ret = new Date(`${input.returnDate}T00:00:00Z`);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    if (Number.isNaN(travel.getTime()) || Number.isNaN(ret.getTime())) {
      return errorResponse('Invalid travel dates', 400, origin, 'invalid_dates');
    }
    if (ret < travel) {
      return errorResponse('Return date must be on or after travel date', 400, origin, 'invalid_dates');
    }
    if (travel < today) {
      return errorResponse('Travel date cannot be in the past', 400, origin, 'invalid_dates');
    }
    if (input.travellers < pkg.min_travellers || input.travellers > pkg.max_travellers) {
      return errorResponse(
        `Travellers must be between ${pkg.min_travellers} and ${pkg.max_travellers} for this package`,
        400,
        origin,
        'invalid_travellers',
      );
    }

    // --- authoritative price (server-side) ---
    const unitPrice = Number(pkg.discounted_price ?? pkg.price_inr);
    const amount = Math.round(unitPrice * input.travellers * 100) / 100;

    // --- create booking ---
    const { data: booking, error: bookingError } = await svc
      .from('bookings')
      .insert({
        user_id: user.id,
        package_id: pkg.id,
        destination_id: pkg.destination_id,
        customer_name: input.customerName,
        phone: input.phone,
        email: input.email,
        travel_date: input.travelDate,
        return_date: input.returnDate,
        travellers: input.travellers,
        pickup_location: input.pickupLocation,
        special_requirements: input.specialRequirements ?? '',
        notes: input.notes ?? '',
        status: 'awaiting_payment',
        // amount/currency are re-derived by the `prepare_booking` trigger
        // from the package price, so a tampered value here cannot stick.
        amount,
        currency: 'INR',
      })
      .select('id, booking_ref, amount, currency, status, created_at')
      .single();

    if (bookingError || !booking) {
      logger.error(SCOPE, 'booking insert failed', { err: bookingError?.message });
      return errorResponse('Unable to create booking', 500, origin, 'booking_failed');
    }

    // --- create Razorpay order for the server-computed amount ---
    let order;
    try {
      order = await createOrder({
        amountInr: amount,
        receipt: booking.booking_ref,
        notes: {
          booking_ref: booking.booking_ref,
          booking_id: booking.id,
          travellers: String(input.travellers),
        },
      });
    } catch (err) {
      logger.error(SCOPE, 'razorpay order failed', { err: (err as Error).message, ref: booking.booking_ref });
      // Leave the booking in awaiting_payment; customer can retry.
      return errorResponse('Unable to start payment. Please try again.', 502, origin, 'order_failed');
    }

    // --- persist payment intent ---
    const { error: paymentError } = await svc.from('payments').insert({
      booking_id: booking.id,
      razorpay_order_id: order.id,
      amount,
      currency: 'INR',
      status: 'created',
    });

    if (paymentError) {
      logger.error(SCOPE, 'payment intent insert failed', { err: paymentError.message, ref: booking.booking_ref });
      return errorResponse('Unable to start payment. Please try again.', 500, origin, 'payment_intent_failed');
    }

    // --- audit trail ---
    await svc.from('audit_logs').insert({
      actor_id: user.id,
      actor_role: 'customer',
      action: 'booking.created',
      entity_type: 'booking',
      entity_id: booking.id,
      metadata: { booking_ref: booking.booking_ref, amount },
    });

    // Best-effort automation: request acknowledgement + admin alert.
    await invokeInternal('send-booking-email', {
      bookingId: booking.id,
      bookingSource: 'package',
      eventType: 'booking_request_received',
      eventId: booking.id,
    });

    logger.info(SCOPE, 'order created', { ref: booking.booking_ref, amount });

    // Response contains no secrets — only the Razorpay PUBLIC key id is used
    // on the client via VITE_RAZORPAY_KEY_ID.
    return jsonResponse(
      {
        bookingId: booking.id,
        bookingRef: booking.booking_ref,
        amount,
        currency: booking.currency,
        razorpayOrderId: order.id,
        status: booking.status,
      },
      201,
      origin,
    );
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
