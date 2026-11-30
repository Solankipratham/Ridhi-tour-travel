// ---------------------------------------------------------------------------
// send-auth-sms — Supabase Auth `send-sms-otp` HTTP hook receiver.
//
// Flow: Supabase Auth generates the OTP -> signs the request with
// SUPABASE_AUTH_HOOK_SECRET -> this function verifies the HMAC over the RAW
// body -> extracts the exact OTP Supabase generated -> delivers it through
// Fast2SMS using an approved DLT template -> reports failure back so Auth
// does not silently pretend the SMS was sent.
//
// This function NEVER generates, stores or verifies an OTP itself.
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { verifyHookSignature, extractOtpFromRawSms, isValidIndianPhone } from '../_shared/auth.ts';
import { sendFast2Sms } from '../_shared/sms.ts';
import { rateLimit, clientKey } from '../_shared/ratelimit.ts';
import { logger } from '../_shared/log.ts';

const SCOPE = 'send-auth-sms';

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const origin = req.headers.get('Origin');

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405, origin, 'method_not_allowed');
  }

  // 1. Rate limit per client IP — throttles hook flooding.
  const rl = rateLimit(clientKey(req, 'send-auth-sms'), { limit: 30, windowMs: 60_000 });
  if (!rl.allowed) {
    return jsonResponse(
      { error: 'Too many requests', code: 'rate_limited', retryAfter: rl.retryAfterSeconds },
      429,
      origin,
      { 'Retry-After': String(rl.retryAfterSeconds) },
    );
  }

  // 2. Read the RAW body first — the signature covers exact bytes.
  const rawBody = await req.text();

  // 3. Authenticate the caller: only Supabase Auth may invoke this.
  const signatureValid = await verifyHookSignature(req, rawBody);
  if (!signatureValid) {
    logger.warn(SCOPE, 'rejected: invalid hook signature');
    return errorResponse('Unauthorized', 401, origin, 'invalid_signature');
  }

  // 4. Parse + validate the hook payload.
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return errorResponse('Malformed payload', 400, origin, 'malformed_payload');
  }

  const rawSms = typeof payload.raw_sms === 'string' ? payload.raw_sms : '';
  const phone = typeof payload.phone === 'string' ? payload.phone : '';
  const event = typeof payload.event === 'string' ? payload.event : 'send_sms_otp';

  if (!rawSms) {
    logger.error(SCOPE, 'missing raw_sms in hook payload');
    return errorResponse('Malformed payload', 400, origin, 'missing_raw_sms');
  }

  // Normalise to +91XXXXXXXXXX (Supabase may store bare 10-digit numbers).
  let e164 = phone;
  if (/^\d{10}$/.test(phone)) e164 = `+91${phone}`;
  else if (/^91\d{10}$/.test(phone)) e164 = `+${phone}`;

  if (!isValidIndianPhone(e164)) {
    logger.warn(SCOPE, 'invalid phone in hook payload', { event });
    return errorResponse('Invalid phone number', 400, origin, 'invalid_phone');
  }

  // 5. Extract the OTP Supabase generated (fail closed if absent).
  const otp = extractOtpFromRawSms(rawSms);
  if (!otp) {
    logger.error(SCOPE, 'could not locate OTP in Supabase message');
    return errorResponse('Message template not supported', 500, origin, 'otp_extract_failed');
  }

  const templateId = Deno.env.get('FAST2SMS_TEMPLATE_ID');
  const senderId = Deno.env.get('FAST2SMS_SENDER_ID') ?? 'RIDDHI';
  if (!templateId) {
    logger.error(SCOPE, 'FAST2SMS_TEMPLATE_ID not configured');
    return errorResponse('SMS provider not configured', 500, origin, 'sms_not_configured');
  }

  // 6. Deliver the EXACT OTP Supabase generated.
  const masked = `${e164.slice(0, 5)}*****${e164.slice(-2)}`;
  const result = await sendFast2Sms({
    templateId,
    senderId,
    to: e164,
    route: 'transactional',
    // Fast2SMS DLT templates take variable values in template order.
    // Supabase's message contains only the OTP, so we pass it as the code var.
    variables: [otp],
  });

  // NOTE: `otp` is never logged (log.ts redacts `otp`/`code` keys, and we
  // only pass metadata here).
  if (!result.ok) {
    logger.error(SCOPE, 'delivery failed', { masked, reason: result.error });
    // Surface the failure so Supabase Auth reports a delivery error to the
    // customer instead of claiming success.
    return errorResponse('SMS delivery failed', 502, origin, 'sms_delivery_failed');
  }

  logger.info(SCOPE, 'delivered', { masked, messageId: result.messageId, event });

  // Supabase expects a JSON body; a non-2xx aborts OTP delivery.
  return jsonResponse({ ok: true, messageId: result.messageId ?? null }, 200, origin);
});
