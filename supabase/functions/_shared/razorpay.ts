// ---------------------------------------------------------------------------
// _shared/razorpay.ts — server-side Razorpay API client.
// The key secret NEVER leaves the Edge Function runtime.
// ---------------------------------------------------------------------------

import { verifyRazorpaySignature, hmacSha256Hex } from './crypto.ts';
import { logger } from './log.ts';

const BASE_URL = 'https://api.razorpay.com/v1';

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  status: 'created' | 'paid' | 'failed';
  receipt: string;
  created_at: number;
}

export interface RazorpayPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed' | 'partial_refunded';
  method?: string;
  error_description?: string;
  created_at: number;
}

function credentials(): { keyId: string; keySecret: string } {
  const keyId = Deno.env.get('RAZORPAY_KEY_ID');
  const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
  if (!keyId || !keySecret) throw new Error('razorpay_not_configured');
  return { keyId, keySecret };
}

async function razorpayFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { keyId, keySecret } = credentials();
  const auth = btoa(`${keyId}:${keySecret}`);

  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(20_000),
  });

  const json = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
  if (!res.ok) {
    logger.warn('razorpay', 'api_error', {
      path,
      status: res.status,
      desc: json.error?.description,
    });
    throw new Error(`razorpay_${res.status}`);
  }
  return json;
}

/**
 * Create an order. Amount is always provided by the SERVER after reading the
 * package price from the database — never from a browser payload.
 */
export async function createOrder(input: {
  amountInr: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrder> {
  if (!Number.isFinite(input.amountInr) || input.amountInr <= 0) {
    throw new Error('invalid_amount');
  }
  // Razorpay expects the smallest currency unit (paise).
  const amountPaise = Math.round(input.amountInr * 100);

  return razorpayFetch<RazorpayOrder>('/orders', {
    method: 'POST',
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: input.receipt.slice(0, 255),
      notes: input.notes ?? {},
    }),
  });
}

export async function fetchPayment(paymentId: string): Promise<RazorpayPayment> {
  if (!/^pay_[A-Za-z0-9]+$/.test(paymentId)) throw new Error('invalid_payment_id');
  return razorpayFetch<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}`);
}

export async function fetchOrder(orderId: string): Promise<RazorpayOrder> {
  if (!/^order_[A-Za-z0-9]+$/.test(orderId)) throw new Error('invalid_order_id');
  return razorpayFetch<RazorpayOrder>(`/orders/${encodeURIComponent(orderId)}`);
}

export async function refundPayment(input: {
  paymentId: string;
  amountInr?: number;
  speed?: 'optimum' | 'instant';
}): Promise<{ id: string; status: string }> {
  const body: Record<string, unknown> = { speed: input.speed ?? 'optimum' };
  if (input.amountInr !== undefined) body.amount = Math.round(input.amountInr * 100);
  return razorpayFetch(`/payments/${encodeURIComponent(input.paymentId)}/refund`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/**
 * Verify the checkout callback signature:
 *   HMAC_SHA256(order_id + '|' + payment_id, RAZORPAY_WEBHOOK_SECRET)
 * (Razorpay uses the key secret for checkout verification and the webhook
 * secret for webhooks; both are accepted here, supplied by the caller.)
 */
export async function verifyCheckoutSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): Promise<boolean> {
  return verifyRazorpaySignature(
    `${input.orderId}|${input.paymentId}`,
    input.signature,
    input.secret,
  );
}

/** Verify a webhook HMAC over the RAW request body. */
export async function verifyWebhookSignature(
  rawBody: string,
  signature: string | null,
): Promise<boolean> {
  if (!signature) return false;
  const secret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET');
  if (!secret) {
    logger.error('razorpay', 'RAZORPAY_WEBHOOK_SECRET missing');
    return false;
  }
  const expected = await hmacSha256Hex(secret, rawBody);
  const a = new TextEncoder().encode(expected.toLowerCase());
  const b = new TextEncoder().encode(signature.toLowerCase());
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

/** Authoritative server-side check: order paid AND amount matches. */
export async function verifyOrderPayment(input: {
  orderId: string;
  paymentId: string;
  expectedAmountInr: number;
}): Promise<{ verified: boolean; reason?: string; payment?: RazorpayPayment }> {
  let payment: RazorpayPayment;
  try {
    payment = await fetchPayment(input.paymentId);
  } catch {
    return { verified: false, reason: 'payment_lookup_failed' };
  }

  if (payment.order_id !== input.orderId) return { verified: false, reason: 'order_mismatch' };
  if (payment.status !== 'captured' && payment.status !== 'authorized') {
    return { verified: false, reason: `status_${payment.status}`, payment };
  }

  const expectedPaise = Math.round(input.expectedAmountInr * 100);
  if (payment.amount !== expectedPaise) {
    logger.error('razorpay', 'amount_mismatch', {
      expected: expectedPaise,
      received: payment.amount,
    });
    return { verified: false, reason: 'amount_mismatch', payment };
  }
  if (payment.currency !== 'INR') return { verified: false, reason: 'currency_mismatch', payment };

  return { verified: true, payment };
}
