// ---------------------------------------------------------------------------
// verify-payment — server-side verification of a Razorpay checkout callback.
//
// The browser callback is treated as UNTRUSTED:
//   1. signature is verified against RAZORPAY_KEY_SECRET
//   2. payment is fetched from the Razorpay API (authoritative)
//   3. order id, payment id, amount and currency are cross-checked against
//      the amount WE computed from the package price
//   4. only then does the booking move to `paid`
//   5. processing is idempotent — repeated calls return the same result
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireUser, AuthError } from '../_shared/auth.ts';
import { serviceClient } from '../_shared/auth.ts';
import { parseOrThrow, verifyPaymentSchema, ValidationError } from '../_shared/validation.ts';
import { verifyCheckoutSignature, verifyOrderPayment } from '../_shared/razorpay.ts';
import { rateLimit, clientKey } from '../_shared/ratelimit.ts';
import { logger } from '../_shared/log.ts';

const SCOPE = 'verify-payment';

interface BookingRow {
  id: string;
  user_id: string;
  booking_ref: string;
  amount: number;
  currency: string;
  status: string;
}

interface PaymentRow {
  id: string;
  booking_id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  amount: number;
  currency: string;
  status: string;
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;
  const origin = req.headers.get('Origin');

  if (req.method !== 'POST') return errorResponse('Method not allowed', 405, origin);

  const rl = rateLimit(clientKey(req, 'verify-payment'), { limit: 30, windowMs: 60_000 });
  if (!rl.allowed) {
    return jsonResponse(
      { error: 'Too many requests', code: 'rate_limited', retryAfter: rl.retryAfterSeconds },
      429,
      origin,
      { 'Retry-After': String(rl.retryAfterSeconds) },
    );
  }

  try {
    const { user } = await requireUser(req);

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return errorResponse('Malformed JSON', 400, origin, 'malformed_json');
    }
    const input = parseOrThrow(verifyPaymentSchema, body);

    const svc = serviceClient();

    // --- load booking (ownership check prevents IDOR) ---
    const { data: booking } = await svc
      .from('bookings')
      .select('id, user_id, booking_ref, amount, currency, status')
      .eq('id', input.bookingId)
      .maybeSingle<BookingRow>();

    if (!booking) return errorResponse('Booking not found', 404, origin, 'not_found');
    if (booking.user_id !== user.id) {
      // Do not leak existence of other users' bookings.
      logger.warn(SCOPE, 'ownership mismatch', { bookingId: input.bookingId });
      return errorResponse('Booking not found', 404, origin, 'not_found');
    }

    // --- load our payment intent ---
    const { data: payment } = await svc
      .from('payments')
      .select('id, booking_id, razorpay_order_id, razorpay_payment_id, amount, currency, status')
      .eq('razorpay_order_id', input.razorpay_order_id)
      .maybeSingle<PaymentRow>();

    if (!payment || payment.booking_id !== booking.id) {
      return errorResponse('Payment not found for this booking', 404, origin, 'payment_not_found');
    }

    // --- IDEMPOTENT: already verified? return current state, no rework. ---
    if (booking.status === 'paid' || booking.status === 'confirmed' || booking.status === 'completed') {
      return jsonResponse(
        { ok: true, bookingId: booking.id, bookingRef: booking.booking_ref, status: booking.status, alreadyProcessed: true },
        200,
        origin,
      );
    }

    // --- 1. verify the signature (HMAC over order_id|payment_id) ---
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!keySecret) {
      logger.error(SCOPE, 'RAZORPAY_KEY_SECRET missing');
      return errorResponse('Payment verification unavailable', 500, origin, 'not_configured');
    }

    const signatureValid = await verifyCheckoutSignature({
      orderId: input.razorpay_order_id,
      paymentId: input.razorpay_payment_id,
      signature: input.razorpay_signature,
      secret: keySecret,
    });

    if (!signatureValid) {
      logger.warn(SCOPE, 'invalid checkout signature', { ref: booking.booking_ref });
      await svc.from('audit_logs').insert({
        actor_id: user.id,
        actor_role: 'customer',
        action: 'payment.signature_invalid',
        entity_type: 'booking',
        entity_id: booking.id,
        metadata: { booking_ref: booking.booking_ref },
      });
      return errorResponse('Payment signature verification failed', 400, origin, 'invalid_signature');
    }

    // --- 2. ask Razorpay (authoritative) + 3. amount/currency/order checks ---
    const verification = await verifyOrderPayment({
      orderId: input.razorpay_order_id,
      paymentId: input.razorpay_payment_id,
      expectedAmountInr: booking.amount,
    });

    if (!verification.verified || !verification.payment) {
      logger.error(SCOPE, 'server-side verification failed', {
        ref: booking.booking_ref,
        reason: verification.reason,
      });
      await svc
        .from('bookings')
        .update({ status: 'payment_failed', status_reason: `Payment verification failed: ${verification.reason}` })
        .eq('id', booking.id)
        .eq('status', 'awaiting_payment');
      return errorResponse('Payment could not be verified', 400, origin, 'verification_failed');
    }

    // --- 4. mark paid (idempotent update guarded by status) ---
    const paidStatuses = ['awaiting_payment', 'payment_failed'];
    const { data: updatedBooking } = await svc
      .from('bookings')
      .update({ status: 'paid', status_reason: '' })
      .eq('id', booking.id)
      .in('status', paidStatuses)
      .select('id, booking_ref, status')
      .maybeSingle();

    await svc
      .from('payments')
      .update({
        status: 'captured',
        razorpay_payment_id: input.razorpay_payment_id,
        method: verification.payment.method ?? null,
        captured_at: new Date().toISOString(),
      })
      .eq('id', payment.id);

    await svc.from('audit_logs').insert({
      actor_id: user.id,
      actor_role: 'customer',
      action: 'payment.verified',
      entity_type: 'booking',
      entity_id: booking.id,
      metadata: {
        booking_ref: booking.booking_ref,
        amount: booking.amount,
        payment_id: input.razorpay_payment_id,
      },
    });

    logger.info(SCOPE, 'payment verified', { ref: booking.booking_ref });

    // --- 5. fire-and-forget notification (best effort; webhook is the
    //         authoritative path, this is for immediacy) ---
    try {
      await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-booking-notification`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!}`,
        },
        body: JSON.stringify({ bookingId: booking.id, type: 'payment_successful' }),
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      logger.warn(SCOPE, 'notification dispatch skipped (webhook will cover it)');
    }

    return jsonResponse(
      {
        ok: true,
        bookingId: booking.id,
        bookingRef: booking.booking_ref,
        status: updatedBooking?.status ?? 'paid',
      },
      200,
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
