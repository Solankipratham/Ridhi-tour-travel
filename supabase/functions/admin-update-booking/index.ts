// ---------------------------------------------------------------------------
// admin-update-booking — server-side booking status workflow for admins.
//
// Security:
//   * JWT verified, role loaded from the DATABASE (never from the client)
//   * only admin/super_admin may call
//   * status transitions follow an explicit allow-list
//   * `refunded` requires an existing captured payment + Razorpay refund call
//   * every change writes booking_status_history + audit_logs
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAdmin, AuthError, serviceClient } from '../_shared/auth.ts';
import { parseOrThrow, adminUpdateBookingSchema, ValidationError } from '../_shared/validation.ts';
import { refundPayment } from '../_shared/razorpay.ts';
import { logger } from '../_shared/log.ts';

const SCOPE = 'admin-update-booking';

/** Allowed transitions — terminal states cannot be re-entered casually. */
const TRANSITIONS: Record<string, string[]> = {
  awaiting_payment: ['paid', 'payment_failed', 'confirmed', 'cancelled'],
  payment_failed: ['awaiting_payment', 'paid', 'cancelled'],
  paid: ['confirmed', 'cancelled', 'refunded'],
  confirmed: ['completed', 'cancelled', 'refunded'],
  cancelled: ['refunded', 'awaiting_payment'],
  completed: ['refunded'],
  refunded: [],
};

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
    const input = parseOrThrow(adminUpdateBookingSchema, body);

    const svc = serviceClient();

    const { data: booking } = await svc
      .from('bookings')
      .select('id, booking_ref, status, amount, user_id')
      .eq('id', input.bookingId)
      .maybeSingle();

    if (!booking) return errorResponse('Booking not found', 404, origin, 'not_found');

    const allowedNext = TRANSITIONS[booking.status] ?? [];
    if (!allowedNext.includes(input.status)) {
      return errorResponse(
        `Cannot move a booking from ${booking.status} to ${input.status}`,
        409,
        origin,
        'invalid_transition',
      );
    }

    // --- refunds require a real captured payment, executed server-side ---
    if (input.status === 'refunded') {
      const { data: payment } = await svc
        .from('payments')
        .select('id, razorpay_payment_id, amount, status, refunded_amount')
        .eq('booking_id', booking.id)
        .in('status', ['captured', 'partially_refunded', 'refunded'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!payment?.razorpay_payment_id) {
        return errorResponse('No captured payment found to refund', 409, origin, 'no_payment');
      }

      const remaining = Number(payment.amount) - Number(payment.refunded_amount || 0);
      if (remaining <= 0) {
        return errorResponse('Payment already fully refunded', 409, origin, 'already_refunded');
      }

      try {
        await refundPayment({ paymentId: payment.razorpay_payment_id, amountInr: remaining });
      } catch (err) {
        logger.error(SCOPE, 'razorpay refund failed', { err: (err as Error).message });
        return errorResponse('Refund could not be initiated at Razorpay', 502, origin, 'refund_failed');
      }
      // The webhook (`refund.processed`) finalises status + logs the refund.
      return jsonResponse(
        { ok: true, bookingRef: booking.booking_ref, status: booking.status, refundInitiated: true },
        200,
        origin,
      );
    }

    // --- apply status change (service role; trigger records history) ---
    const patch: Record<string, unknown> = { status: input.status, status_reason: input.reason };
    if (input.status === 'confirmed') patch.confirmed_at = new Date().toISOString();
    if (input.status === 'cancelled') patch.cancelled_at = new Date().toISOString();
    if (input.status === 'completed') patch.completed_at = new Date().toISOString();

    const { data: updated, error: updateError } = await svc
      .from('bookings')
      .update(patch)
      .eq('id', booking.id)
      .select('id, booking_ref, status')
      .single();

    if (updateError) {
      logger.error(SCOPE, 'update failed', { err: updateError.message });
      return errorResponse('Unable to update booking', 500, origin, 'update_failed');
    }

    await svc.from('audit_logs').insert({
      actor_id: ctx.user.id,
      actor_role: ctx.role,
      action: `booking.${input.status}`,
      entity_type: 'booking',
      entity_id: booking.id,
      metadata: { booking_ref: booking.booking_ref, from: booking.status, reason: input.reason },
    });

    // Notify the customer through their verified channels (best effort).
    const notifyType =
      input.status === 'confirmed'
        ? 'booking_confirmed'
        : input.status === 'cancelled'
          ? 'booking_cancelled'
          : input.status === 'refunded'
            ? 'refund_update'
            : 'booking_update';

    await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-booking-notification`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!}`,
      },
      body: JSON.stringify({ bookingId: booking.id, type: notifyType }),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => undefined);

    logger.info(SCOPE, 'booking updated', { ref: booking.booking_ref, to: input.status, by: ctx.user.id });

    return jsonResponse({ ok: true, bookingRef: updated.booking_ref, status: updated.status }, 200, origin);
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
