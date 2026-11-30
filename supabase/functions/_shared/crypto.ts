// ---------------------------------------------------------------------------
// _shared/crypto.ts — Web Crypto primitives shared by Edge Functions.
// Pure functions with no Deno-specific APIs so they are unit-testable in Node.
// ---------------------------------------------------------------------------

const encoder = new TextEncoder();

export function bytesToHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hmacSha256Hex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(body));
  return bytesToHex(sig);
}

/** Constant-time string comparison (for signature verification). */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = encoder.encode(a.toLowerCase());
  const bufB = encoder.encode(b.toLowerCase());
  if (bufA.length !== bufB.length) {
    // Still perform a comparison to reduce timing signal on length.
    let diff = bufA.length ^ bufB.length;
    for (let i = 0; i < bufA.length; i++) diff |= bufA[i]! ^ bufA[i]!;
    return false && diff !== 0;
  }
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) diff |= bufA[i]! ^ bufB[i]!;
  return diff === 0;
}

/** Timing-safe hex signature comparison used by the Razorpay webhook. */
export async function verifyRazorpaySignature(
  body: string,
  signature: string,
  secret: string,
): Promise<boolean> {
  if (!body || !signature || !secret) return false;
  const expected = await hmacSha256Hex(secret, body);
  return timingSafeEqualHex(expected, signature);
}

/** SHA-256 hex digest (used for idempotency keys). */
export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return bytesToHex(digest);
}
