// ---------------------------------------------------------------------------
// send-review-notification — best-effort admin alert for a freshly submitted
// review.
//
// The public site inserts reviews directly (RLS `reviews_public_insert`), so
// this function exists purely to alert admins afterwards:
//   * the review must exist and still be `pending` (no alerts for approved
//     or rejected rows — nothing new to moderate)
//   * the actual email is sent by send-admin-notification via an internal
//     service-to-service call; recipients come from ADMIN_EMAIL plus the business inbox
//   * dedupe lives in send-admin-notification (one mail per review per admin)
//   * rate limited; a failure never affects the review itself
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/auth.ts';
import { invokeInternal } from '../_shared/internal-invoke.ts';
import { parseOrThrow, sendReviewNotificationSchema, ValidationError } from '../_shared/validation.ts';
import { rateLimit, clientKey } from '../_shared/ratelimit.ts';
import { logger } from '../_shared/log.ts';

const SCOPE = 'send-review-notification';

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const origin = req.headers.get('Origin');
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405, origin, 'method_not_allowed');
  }

  const rl = rateLimit(clientKey(req, SCOPE), { limit: 10, windowMs: 60_000 });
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
    const input = parseOrThrow(sendReviewNotificationSchema, body ?? {});

    const supabase = serviceClient();
    const { data: review, error } = await supabase
      .from('reviews')
      .select('id, status')
      .eq('id', input.reviewId)
      .maybeSingle();

    if (error) {
      logger.warn(SCOPE, 'review_lookup_failed', { code: error.code ?? null });
      return errorResponse('Unable to process this review alert', 502, origin, 'lookup_failed');
    }
    if (!review) {
      return errorResponse('Review not found', 404, origin, 'review_not_found');
    }
    // Only pending reviews are newsworthy — nothing else to alert about.
    if (review.status !== 'pending') {
      return jsonResponse({ ok: true, skipped: true, reason: 'not_pending' }, 200, origin);
    }

    const notified = await invokeInternal('send-admin-notification', {
      eventType: 'admin_new_review',
      reviewId: input.reviewId,
      force: input.force,
    });

    if (!notified) {
      // Best-effort: the review is saved either way.
      logger.warn(SCOPE, 'admin_alert_failed', { reviewId: input.reviewId });
      return jsonResponse({ ok: true, notified: false }, 200, origin);
    }

    return jsonResponse({ ok: true, notified: true }, 200, origin);
  } catch (error) {
    if (error instanceof ValidationError) {
      return errorResponse('Invalid request', 400, origin, 'validation_error');
    }
    logger.error(SCOPE, 'unexpected_error', { err: (error as Error).message });
    return errorResponse('Unable to process this review alert', 500, origin, 'request_failed');
  }
});
