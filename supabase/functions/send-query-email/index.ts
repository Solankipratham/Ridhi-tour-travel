// ---------------------------------------------------------------------------
// send-query-email — enquiry acknowledgement + admin reply delivery.
// Recipients always come from the stored enquiry row. Public callers may only
// request the one-time acknowledgement for an existing enquiry; replies
// require an admin role.
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { isServiceCaller, requireAdmin, serviceClient, type AuthContext } from '../_shared/auth.ts';
import { finalizeEmailLog, queueEmailLog } from '../_shared/email-delivery.ts';
import { recordActivity } from '../_shared/activity.ts';
import { getSiteUrl, getSupportEmail, renderEmail, sendRenderedEmail } from '../_shared/email.ts';
import { invokeInternal } from '../_shared/internal-invoke.ts';
import { parseOrThrow, sendQueryEmailSchema, ValidationError } from '../_shared/validation.ts';
import { rateLimit, clientKey } from '../_shared/ratelimit.ts';
import { sha256Hex } from '../_shared/crypto.ts';
import { logger } from '../_shared/log.ts';
import type { EmailLine } from '../_shared/email-templates.ts';

const SCOPE = 'send-query-email';

interface EnquiryRow {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  destination: string | null;
  message: string;
  user_id: string | null;
  handled: boolean;
  status: string;
  reply_text: string | null;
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
    const input = parseOrThrow(sendQueryEmailSchema, body ?? {});
    const isReply = input.eventType === 'enquiry_reply';
    const isService = await isServiceCaller(req);

    let actor: AuthContext | null = null;
    if (isReply && !isService) {
      actor = await requireAdmin(req, { allow: ['admin', 'super_admin'] });
    }
    if (input.force && !isService && actor?.role !== 'admin' && actor?.role !== 'super_admin') {
      return errorResponse('Insufficient permissions', 403, origin, 'insufficient_permissions');
    }

    const supabase = serviceClient();
    const { data: rawEnquiry, error: enquiryError } = await supabase
      .from('enquiries')
      .select('id,name,email,phone,destination,message,user_id,handled,status,reply_text')
      .eq('id', input.enquiryId)
      .maybeSingle();

    if (enquiryError || !rawEnquiry) {
      return errorResponse('Enquiry not found', 404, origin, 'enquiry_not_found');
    }
    const enquiry = rawEnquiry as unknown as EnquiryRow;

    if (isReply) {
      const reply = String(input.reply ?? '').trim();
      const { error: updateError } = await supabase
        .from('enquiries')
        .update({
          reply_text: reply,
          replied_at: new Date().toISOString(),
          replied_by: actor?.user.id ?? null,
          handled: true,
          status: 'replied',
        })
        .eq('id', enquiry.id);

      if (updateError) {
        return errorResponse('Unable to store reply', 500, origin, 'reply_update_failed');
      }

      if (enquiry.user_id) {
        await recordActivity(supabase, {
          userId: enquiry.user_id,
          eventType: 'query_reply_received',
          title: 'Reply to your enquiry',
          description: 'The Riddhi Tour & Travels team replied to your enquiry.',
          relatedEnquiryId: enquiry.id,
          metadata: { status: 'replied' },
        });
      }
    }

    // The admin alert must never depend on the customer acknowledgement: it
    // fires here — before recipient validation and before delivery — so every
    // saved enquiry reaches the admin inbox even when the customer left no
    // email address or the provider fails afterwards. send-admin-notification
    // deduplicates per enquiry + recipient and is service-to-service only.
    if (!isReply) {
      await invokeInternal('send-admin-notification', {
        eventType: 'admin_new_enquiry',
        enquiryId: enquiry.id,
      });
    }

    const recipient = String(enquiry.email ?? '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(recipient)) {
      // Nothing to acknowledge. A reply still needs a recipient to deliver to.
      if (isReply) {
        return errorResponse('Enquiry has no valid email address', 409, origin, 'missing_recipient');
      }
      return jsonResponse({ ok: true, skipped: true, reason: 'no_customer_email' }, 200, origin);
    }

    const recipientLimit = rateLimit(
      `send-query-email:recipient:${(await sha256Hex(recipient)).slice(0, 32)}`,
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
      { label: 'Name', value: enquiry.name },
      { label: 'Phone', value: enquiry.phone },
      { label: 'Destination', value: enquiry.destination || 'Not specified' },
      { label: 'Enquiry', value: enquiry.message.slice(0, 500) },
    ];
    if (isReply) lines.push({ label: 'Our reply', value: String(input.reply ?? '').slice(0, 1000) });

    const rendered = renderEmail(input.eventType, {
      name: enquiry.name,
      lines,
      message: isReply
        ? String(input.reply ?? '').slice(0, 1000)
        : `We received your enquiry about ${enquiry.destination || 'your travel plans'}.`,
      siteUrl: getSiteUrl(),
      supportEmail: getSupportEmail(),
    });

    const suffix = isReply
      ? `reply:${(await sha256Hex(String(input.reply ?? ''))).slice(0, 16)}`
      : 'received';
    const dedupeKey = `enquiry:${enquiry.id}:${suffix}`;
    const queued = await queueEmailLog(supabase, {
      recipientEmail: recipient,
      recipientUserId: enquiry.user_id,
      emailType: input.eventType,
      subject: rendered.subject,
      relatedEnquiryId: enquiry.id,
      dedupeKey: input.force ? null : dedupeKey,
      metadata: { source: isReply ? 'admin_reply' : 'public_form' },
    });

    if (queued.duplicate) {
      return jsonResponse({ ok: true, duplicate: true }, 200, origin);
    }

    const result = await sendRenderedEmail({
      to: recipient,
      rendered,
      tag: input.eventType,
      idempotencyKey: queued.id ?? undefined,
    });

    await finalizeEmailLog(supabase, {
      logId: queued.id,
      ok: result.ok,
      providerMessageId: result.id ?? null,
      error: result.error ?? null,
      recipientUserId: enquiry.user_id,
      emailType: input.eventType,
      relatedEnquiryId: enquiry.id,
    });

    if (!result.ok) {
      return errorResponse('Enquiry email could not be delivered', 502, origin, 'email_delivery_failed');
    }

    return jsonResponse({ ok: true, id: result.id ?? null }, 200, origin);
  } catch (error) {
    if (error instanceof ValidationError) {
      return errorResponse('Invalid request', 400, origin, 'validation_error');
    }
    const status = (error as { status?: number }).status ?? 500;
    const message = status === 401 ? 'Authentication required' : status === 403 ? 'Insufficient permissions' : 'Unable to send enquiry email';
    if (status >= 500) logger.error(SCOPE, 'unexpected_error', { status });
    return errorResponse(message, status, origin, 'request_failed');
  }
});
