// ---------------------------------------------------------------------------
// razorpay-webhook — authoritative payment state transition endpoint.
//
// Security:
//   * HMAC verified over the RAW request body with RAZORPAY_WEBHOOK_SECRET
//   * `verify_jwt = false` (Razorpay cannot send a Supabase JWT), so the
//     signature is the ONLY authentication
//   * idempotent: webhook_events has a UNIQUE (provider, event_id); duplicate
//     deliveries are recorded as `duplicate` and never re-processed
//   * never trusts amount/currency without cross-checking our own DB rows
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/auth.ts';
import { verifyWebhookSignature } from '../_shared/razorpay.ts';
import { logger } from '../_shared/log.ts';

const SCOPE = 'razorpay-webhook';

interface RazorpayEvent {
  id?: string;
  entity?: string;
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        status?: string;
        method?: string;
        error_description?: string;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
        amount?: number;
        status?: string;
      };
    };
  };
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== 'POST') return errorResponse('Method not allowed', 405, null);

  // RAW body — must be exactly what Razorpay signed.
  const rawBody = await req.text();
  const signature = req.headers.get('x-razorpay-signature');

  const valid = await verifyWebhookSignature(rawBody, signature);
  if (!valid) {
    logger.warn(SCOPE, 'invalid webhook signature');
    return errorResponse('Invalid signature', 401, null, 'invalid_signature');
  }

  let event: RazorpayEvent;
  try {
    event = JSON.parse(rawBody) as RazorpayEvent;
  } catch {
    return errorResponse('Malformed payload', 400, null, 'malformed_payload');
  }

  const eventId = event.id;
  const eventType = event.event ?? '';
  if (!eventId) return errorResponse('Missing event id', 400, null, 'missing_event_id');

  const svc = serviceClient();

  // --- idempotency ledger ---------------------------------------------
  const { data: existing } = await svc
    .from('webhook_events')
    .select('id, status')
    .eq('provider', 'razorpay')
    .eq('event_id', eventId)
    .maybeSingle();

  if (existing) {
    // Duplicate delivery (or a retry after a partial failure).
    if (existing.status === 'processed') {
      logger.info(SCOPE, 'duplicate event ignored', { eventId, eventType });
      return jsonResponse({ ok: true, duplicate: true }, 200, null);
    }
    // Re-process only if the previous attempt failed.
    await svc
      .from('webhook_events')
      .update({ status: 'received', updated_at: new Date().toISOString() })
      .eq('id', existing.id);
  } else {
    const { error: insertError } = await svc.from('webhook_events').insert({
      provider: 'razorpay',
      event_id: eventId,
      event_type: eventType,
      status: 'received',
      payload: event as unknown as Record<string, unknown>,
      signature,
    });
    if (insertError) {
      // Unique violation => a concurrent duplicate won the race.
      if (insertError.code === '23505') {
        logger.info(SCOPE, 'concurrent duplicate ignored', { eventId });
        return jsonResponse({ ok: true, duplicate: true }, 200, null);
      }
      logger.error(SCOPE, 'failed to record event', { err: insertError.message });
      return errorResponse('Unable to process event', 500, null, 'ledger_failed');
    }
  }

  const markEvent = async (status: 'processed' | 'failed', errorMessage?: string) => {
    await svc
      .from('webhook_events')
      .update({
        status,
        processed_at: new Date().toISOString(),
        ...(errorMessage ? { error_message: errorMessage.slice(0, 500) } : {}),
      })
      .eq('provider', 'razorpay')
      .eq('event_id', eventId);
  };

  try {
    switch (eventType) {
      case 'payment.captured': {
        const payment = event.payload?.payment?.entity;
        if (!payment?.id || !payment.order_id) break;

        const { data: paymentRow } = await svc
          .from('payments')
          .select('id, booking_id, amount, currency, status')
          .eq('razorpay_order_id', payment.order_id)
          .maybeSingle();

        if (!paymentRow) {
          logger.warn(SCOPE, 'no payment row for order', { orderId: payment.order_id });
          break;
        }

        // Cross-check amount/currency against OUR stored intent.
        const expectedPaise = Math.round(Number(paymentRow.amount) * 100);
        if (payment.amount !== expectedPaise || payment.currency !== paymentRow.currency) {
          logger.error(SCOPE, 'amount/currency mismatch — not marking paid', {
            expectedPaise,
            got: payment.amount,
          });
          await markEvent('failed', 'amount_mismatch');
          return jsonResponse({ ok: false, reason: 'amount_mismatch' }, 400, null);
        }

        if (paymentRow.status === 'captured') {
          await markEvent('processed');
          break; // already applied
        }

        await svc
          .from('payments')
          .update({
            status: 'captured',
            razorpay_payment_id: payment.id,
            method: payment.method ?? null,
            captured_at: new Date().toISOString(),
          })
          .eq('id', paymentRow.id);

        // Only transition forward from pending states.
        const { data: booking } = await svc
          .from('bookings')
          .update({ status: 'paid', status_reason: '' })
          .eq('id', paymentRow.booking_id)
          .in('status', ['awaiting_payment', 'payment_failed'])
          .select('id, booking_ref, status')
          .maybeSingle();

        await svc.from('audit_logs').insert({
          actor_role: 'service_role',
          action: 'payment.captured',
          entity_type: 'booking',
          entity_id: paymentRow.booking_id,
          metadata: { payment_id: payment.id, order_id: payment.order_id, amount: paymentRow.amount },
        });

        // Trigger the booking-confirmation notification pipeline.
        if (booking) {
          await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-booking-notification`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!}`,
            },
            body: JSON.stringify({ bookingId: paymentRow.booking_id, type: 'payment_successful' }),
            signal: AbortSignal.timeout(10_000),
          }).catch(() => undefined);
        }

        logger.info(SCOPE, 'payment captured', { order: payment.order_id });
        break;
      }

      case 'payment.failed': {
        const payment = event.payload?.payment?.entity;
        if (!payment?.order_id) break;

        const { data: paymentRow } = await svc
          .from('payments')
          .select('id, booking_id')
          .eq('razorpay_order_id', payment.order_id)
          .maybeSingle();

        if (!paymentRow) break;

        await svc
          .from('payments')
          .update({
            status: 'failed',
            razorpay_payment_id: payment.id ?? null,
            failure_reason: (payment.error_description ?? 'Payment failed').slice(0, 300),
          })
          .eq('id', paymentRow.id);

        await svc
          .from('bookings')
          .update({ status: 'payment_failed', status_reason: 'Payment attempt failed' })
          .eq('id', paymentRow.booking_id)
          .eq('status', 'awaiting_payment');

        logger.info(SCOPE, 'payment failed recorded', { order: payment.order_id });
        break;
      }

      case 'refund.processed':
      case 'refund.failed': {
        const refund = event.payload?.refund?.entity;
        if (!refund?.payment_id) break;

        const { data: paymentRow } = await svc
          .from('payments')
          .select('id, booking_id, amount, refunded_amount')
          .eq('razorpay_payment_id', refund.payment_id)
          .maybeSingle();

        if (!paymentRow) break;

        const refundedTotal = (Number(paymentRow.refunded_amount) || 0) + (refund.amount ?? 0) / 100;

        if (eventType === 'refund.processed') {
          await svc
            .from('payments')
            .update({
              status: refundedTotal >= Number(paymentRow.amount) ? 'refunded' : 'partially_refunded',
              refunded_amount: Math.min(refundedTotal, Number(paymentRow.amount)),
              refunded_at: new Date().toISOString(),
            })
            .eq('id', paymentRow.id);

          await svc
            .from('bookings')
            .update({ status: 'refunded', status_reason: 'Refund processed by Razorpay' })
            .eq('id', paymentRow.booking_id)
            .in('status', ['cancelled', 'completed', 'confirmed', 'paid'])
            .select('id, booking_ref')
            .maybeSingle();

          await svc.from('audit_logs').insert({
            actor_role: 'service_role',
            action: 'payment.refunded',
            entity_type: 'booking',
            entity_id: paymentRow.booking_id,
            metadata: { payment_id: refund.payment_id, amount: refund.amount },
          });

          // Notify the customer of the refund.
          await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-booking-notification`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!}`,
            },
            body: JSON.stringify({ bookingId: paymentRow.booking_id, type: 'refund_update' }),
            signal: AbortSignal.timeout(10_000),
          }).catch(() => undefined);
        }
        break;
      }

      default:
        logger.info(SCOPE, 'unhandled event type', { eventType });
    }

    await markEvent('processed');
    // Always 200 for accepted-but-uninteresting events so Razorpay stops retrying.
    return jsonResponse({ ok: true }, 200, null);
  } catch (err) {
    const message = (err as Error).message ?? 'processing_error';
    logger.error(SCOPE, 'processing failed', { eventType, err: message });
    await markEvent('failed', message);
    // 500 => Razorpay retries; the ledger ensures retries stay idempotent.
    return errorResponse('Processing failed', 500, null, 'processing_failed');
  }
});
