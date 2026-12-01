// ---------------------------------------------------------------------------
// send-admin-notification — internal-only admin alert emails.
// Recipients come exclusively from the ADMIN_EMAIL server secret, never from
// the request body, so a caller cannot send arbitrary mail.
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { isServiceCaller, serviceClient } from '../_shared/auth.ts';
import { finalizeEmailLog, queueEmailLog, type EmailLogType } from '../_shared/email-delivery.ts';
import { getAdminEmails, getSiteUrl, getSupportEmail, renderEmail, sendRenderedEmail } from '../_shared/email.ts';
import { parseOrThrow, sendAdminNotificationSchema, ValidationError } from '../_shared/validation.ts';
import { rateLimit, clientKey } from '../_shared/ratelimit.ts';
import { sha256Hex } from '../_shared/crypto.ts';
import { logger } from '../_shared/log.ts';
import type { EmailLine } from '../_shared/email-templates.ts';

const SCOPE = 'send-admin-notification';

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
    const input = parseOrThrow(sendAdminNotificationSchema, body ?? {});

    if (!(await isServiceCaller(req))) {
      return errorResponse('Insufficient permissions', 403, origin, 'insufficient_permissions');
    }

    const admins = getAdminEmails();
    if (admins.length === 0) {
      logger.warn(SCOPE, 'ADMIN_EMAIL not configured; skipping');
      return jsonResponse({ ok: true, skipped: true, reason: 'admin_email_not_configured' }, 200, origin);
    }

    const supabase = serviceClient();
    let lines: EmailLine[] = [];
    let relatedBookingId: string | null = null;
    let relatedTripBookingId: string | null = null;
    let relatedEnquiryId: string | null = null;
    let subjectSuffix = '';

    if (input.eventType === 'admin_new_user' && input.userId) {
      const { data } = await supabase
        .from('profiles')
        .select('full_name,email,phone,created_at,email_verified')
        .eq('id', input.userId)
        .maybeSingle();
      lines = [
        { label: 'Name', value: data?.full_name || 'New customer' },
        { label: 'Email', value: data?.email || '—' },
        { label: 'Phone', value: data?.phone || '—' },
        { label: 'Verified', value: data?.email_verified ? 'Yes' : 'No' },
        { label: 'Registered', value: data?.created_at ? new Date(data.created_at).toLocaleString('en-IN') : '—' },
      ];
      subjectSuffix = data?.full_name || 'New customer';
    } else if (input.eventType === 'admin_new_booking' && (input.bookingId || input.tripBookingId)) {
      if (input.bookingId) {
        const { data } = await supabase
          .from('bookings')
          .select('booking_ref,customer_name,email,phone,travel_date,amount,status')
          .eq('id', input.bookingId)
          .maybeSingle();
        lines = [
          { label: 'Reference', value: data?.booking_ref ?? '—' },
          { label: 'Customer', value: data?.customer_name ?? '—' },
          { label: 'Email', value: data?.email ?? '—' },
          { label: 'Travel date', value: data?.travel_date ?? '—' },
          { label: 'Amount', value: String(data?.amount ?? '—') },
          { label: 'Status', value: data?.status ?? '—' },
        ];
        relatedBookingId = input.bookingId;
        subjectSuffix = data?.booking_ref ?? 'New booking';
      } else if (input.tripBookingId) {
        const { data } = await supabase
          .from('trip_bookings')
          .select('booking_ref,customer_name,email,phone,travel_date,estimated_amount,status')
          .eq('id', input.tripBookingId)
          .maybeSingle();
        lines = [
          { label: 'Reference', value: data?.booking_ref ?? '—' },
          { label: 'Customer', value: data?.customer_name ?? '—' },
          { label: 'Email', value: data?.email ?? '—' },
          { label: 'Travel date', value: data?.travel_date ?? '—' },
          { label: 'Estimated amount', value: String(data?.estimated_amount ?? '—') },
          { label: 'Status', value: data?.status ?? '—' },
        ];
        relatedTripBookingId = input.tripBookingId;
        subjectSuffix = data?.booking_ref ?? 'New trip';
      }
    } else if (input.eventType === 'admin_new_enquiry' && input.enquiryId) {
      const { data } = await supabase
        .from('enquiries')
        .select('name,email,phone,destination,message,created_at')
        .eq('id', input.enquiryId)
        .maybeSingle();
      lines = [
        { label: 'Name', value: data?.name ?? '—' },
        { label: 'Email', value: data?.email ?? '—' },
        { label: 'Phone', value: data?.phone ?? '—' },
        { label: 'Destination', value: data?.destination || 'Not specified' },
        { label: 'Message', value: String(data?.message ?? '').slice(0, 500) },
      ];
      relatedEnquiryId = input.enquiryId;
      subjectSuffix = data?.name ?? 'New enquiry';
    } else if (input.eventType === 'admin_new_review' && input.reviewId) {
      const { data } = await supabase
        .from('reviews')
        .select('customer_name,customer_location,rating,title,text,trip_type,status,created_at')
        .eq('id', input.reviewId)
        .maybeSingle();
      if (!data) {
        return errorResponse('Review not found', 404, origin, 'review_not_found');
      }
      lines = [
        { label: 'Customer', value: data.customer_name ?? '—' },
        { label: 'Location', value: data.customer_location || 'Not specified' },
        { label: 'Rating', value: `${Number(data.rating ?? 0).toFixed(1)} / 5.0` },
        { label: 'Title', value: data.title || '—' },
        { label: 'Review', value: String(data.text ?? '').slice(0, 500) },
        { label: 'Trip type', value: data.trip_type || 'Not specified' },
        { label: 'Status', value: data.status ?? 'pending' },
      ];
      subjectSuffix = data.customer_name ?? 'New review';
    } else {
      return errorResponse('Invalid request', 400, origin, 'validation_error');
    }

    const rendered = renderEmail(input.eventType as EmailLogType, {
      lines,
      siteUrl: getSiteUrl(),
      supportEmail: getSupportEmail(),
    });

    let delivered = 0;
    for (const adminEmail of admins) {
      const recipientHash = (await sha256Hex(adminEmail)).slice(0, 16);
      const dedupeKey = input.force
        ? null
        : `admin:${input.eventType}:${input.userId ?? input.bookingId ?? input.tripBookingId ?? input.enquiryId}:${recipientHash}`;
      const queued = await queueEmailLog(supabase, {
        recipientEmail: adminEmail,
        recipientUserId: null,
        emailType: input.eventType as EmailLogType,
        subject: `${rendered.subject} — ${subjectSuffix}`,
        relatedBookingId,
        relatedTripBookingId,
        relatedEnquiryId,
        dedupeKey,
        metadata: { recipient_role: 'admin' },
      });

      if (queued.duplicate) {
        delivered++;
        continue;
      }

      const result = await sendRenderedEmail({
        to: adminEmail,
        rendered: { ...rendered, subject: `${rendered.subject} — ${subjectSuffix}` },
        tag: input.eventType,
        idempotencyKey: queued.id ?? undefined,
      });

      await finalizeEmailLog(supabase, {
        logId: queued.id,
        ok: result.ok,
        providerMessageId: result.id ?? null,
        error: result.error ?? null,
        emailType: input.eventType as EmailLogType,
        relatedBookingId,
        relatedTripBookingId,
        relatedEnquiryId,
      });

      if (result.ok) delivered++;
    }

    if (delivered === 0) {
      return errorResponse('Admin email could not be delivered', 502, origin, 'email_delivery_failed');
    }

    return jsonResponse({ ok: true, delivered }, 200, origin);
  } catch (error) {
    if (error instanceof ValidationError) {
      return errorResponse('Invalid request', 400, origin, 'validation_error');
    }
    const status = (error as { status?: number }).status ?? 500;
    const message = status === 401 ? 'Authentication required' : status === 403 ? 'Insufficient permissions' : 'Unable to send admin notification';
    if (status >= 500) logger.error(SCOPE, 'unexpected_error', { status });
    return errorResponse(message, status, origin, 'request_failed');
  }
});
