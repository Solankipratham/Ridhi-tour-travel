// ---------------------------------------------------------------------------
// _shared/sms.ts — Fast2SMS delivery ONLY.
//
// Fast2SMS is never used to generate or verify OTPs. Supabase Auth owns the
// OTP lifecycle; we only forward the exact message Supabase asked us to send,
// using an approved DLT template + sender ID.
// ---------------------------------------------------------------------------

import { logger } from './log.ts';

export interface Fast2SmsResult {
  ok: boolean;
  messageId?: string;
  error?: string;
  statusCode: number;
}

export interface SendSmsInput {
  /** Pre-approved DLT template ID configured in the Fast2SMS dashboard. */
  templateId: string;
  /** Variables in the order expected by the template (values only). */
  variables: string[];
  /** E.164 Indian number, e.g. +919876543210 */
  to: string;
  /** Route: 'transactional' (OTP) or 'promotional' (marketing). */
  route?: 'transactional' | 'promotional';
  /** sender ID (DLT approved, e.g. RIDDHI) */
  senderId: string;
}

function normaliseIndianMobile(phone: string): string | null {
  if (typeof phone !== 'string') return null;
  const digits = phone.replace(/[^\d]/g, '');
  if (/^91[6-9]\d{9}$/.test(digits)) return digits;
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  return null;
}

/**
 * Send an OTP/transactional SMS through Fast2SMS.
 * Throws on configuration errors; returns { ok: false } on API rejection so
 * callers can surface a delivery failure to Supabase Auth.
 */
export async function sendFast2Sms(input: SendSmsInput): Promise<Fast2SmsResult> {
  const apiKey = Deno.env.get('FAST2SMS_API_KEY');
  if (!apiKey) {
    logger.error('sms', 'FAST2SMS_API_KEY is not configured');
    return { ok: false, error: 'sms_not_configured', statusCode: 500 };
  }

  const mobile = normaliseIndianMobile(input.to);
  if (!mobile) {
    logger.warn('sms', 'invalid recipient number format');
    return { ok: false, error: 'invalid_recipient', statusCode: 400 };
  }

  const route = input.route ?? 'transactional';
  const payload: Record<string, string> = {
    route,
    message: '',        // DLT template route: template_id + variables
    variables_values: input.variables.join('|'),
    flash: '0',
    numbers: mobile,
  };

  // Promotional/transactional template based send
  if (route === 'transactional') {
    payload.template_id = input.templateId;
    delete payload.message;
  }

  try {
    const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        Authorization: apiKey,
        'Content-Type': 'application/json',
        'cache-control': 'no-cache',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });

    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = {};
    }

    const requested = json.requested as number | undefined;
    const status = json.status as boolean | undefined;

    if (res.ok && (status === true || (requested && requested > 0))) {
      const messageId = (json.message_id as number | undefined)?.toString();
      logger.info('sms', 'delivered', {
        mobile: `${mobile.slice(0, 3)}****${mobile.slice(-2)}`,
        messageId,
        route,
      });
      return { ok: true, messageId, statusCode: res.status };
    }

    // Fast2SMS failure — never log the message body (it contains the OTP).
    const errCode = (json.message as string) || 'provider_error';
    logger.error('sms', 'fast2sms_rejected', { statusCode: res.status, errCode });
    return { ok: false, error: String(errCode).slice(0, 120), statusCode: res.status || 400 };
  } catch (err) {
    logger.error('sms', 'fast2sms_request_failed', { err: (err as Error).name });
    return { ok: false, error: 'provider_unreachable', statusCode: 502 };
  }
}

/**
 * Send a booking/status notification SMS using an approved DLT template
 * with named variables: {name} | {ref} | {status} | {amount}
 */
export async function sendBookingSms(input: {
  to: string;
  name: string;
  bookingRef: string;
  status: string;
  amount?: string;
}): Promise<Fast2SmsResult> {
  const templateId = Deno.env.get('FAST2SMS_BOOKING_TEMPLATE_ID') ?? '';
  const senderId = Deno.env.get('FAST2SMS_SENDER_ID') ?? 'RIDDHI';
  if (!templateId) {
    logger.warn('sms', 'booking template not configured; skipping');
    return { ok: false, error: 'template_missing', statusCode: 500 };
  }
  return sendFast2Sms({
    templateId,
    senderId,
    to: input.to,
    route: 'transactional',
    variables: [input.name, input.bookingRef, input.status, input.amount ?? ''],
  });
}
