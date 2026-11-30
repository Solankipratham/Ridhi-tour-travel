// ---------------------------------------------------------------------------
// Cryptographic primitives: HMAC, constant-time comparison, Razorpay
// signature verification. These are the root of trust for payment webhooks
// and the Supabase Auth SMS hook.
// ---------------------------------------------------------------------------
import { describe, it, expect } from 'vitest';
import {
  hmacSha256Hex,
  timingSafeEqualHex,
  verifyRazorpaySignature,
  sha256Hex,
  bytesToHex,
} from '../../supabase/functions/_shared/crypto.ts';

describe('hmacSha256Hex', () => {
  it('matches Node crypto HMAC-SHA256', async () => {
    const { createHmac } = await import('node:crypto');
    const expected = createHmac('sha256', 'secret').update('payload').digest('hex');
    expect(await hmacSha256Hex('secret', 'payload')).toBe(expected);
  });

  it('is deterministic and length-stable (64 hex chars)', async () => {
    const a = await hmacSha256Hex('k', 'v');
    const b = await hmacSha256Hex('k', 'v');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('changes when either input changes', async () => {
    const base = await hmacSha256Hex('secret', 'body');
    expect(await hmacSha256Hex('secret', 'body ')).not.toBe(base);
    expect(await hmacSha256Hex('secret2', 'body')).not.toBe(base);
  });
});

describe('timingSafeEqualHex', () => {
  it('accepts identical hex regardless of case', () => {
    expect(timingSafeEqualHex('ABCDEF', 'abcdef')).toBe(true);
  });

  it('rejects different values', () => {
    expect(timingSafeEqualHex('abcde0', 'abcdef')).not.toBe(true);
    expect(timingSafeEqualHex('abc', 'abcd')).not.toBe(true);
  });

  it('rejects non-strings', () => {
    expect(timingSafeEqualHex(null as unknown as string, 'abc')).toBe(false);
    expect(timingSafeEqualHex('abc', undefined as unknown as string)).toBe(false);
  });
});

describe('verifyRazorpaySignature', () => {
  const body = JSON.stringify({ event: 'payment.captured' });
  const secret = 'whsec_test';

  it('accepts a signature computed with the same secret', async () => {
    const sig = await hmacSha256Hex(secret, body);
    expect(await verifyRazorpaySignature(body, sig, secret)).toBe(true);
  });

  it('rejects a forged signature', async () => {
    const forged = await hmacSha256Hex('attacker-secret', body);
    expect(await verifyRazorpaySignature(body, forged, secret)).toBe(false);
  });

  it('rejects a tampered body', async () => {
    const sig = await hmacSha256Hex(secret, body);
    expect(await verifyRazorpaySignature(`${body} `, sig, secret)).toBe(false);
  });

  it('fails closed on empty inputs', async () => {
    expect(await verifyRazorpaySignature('', 'sig', secret)).toBe(false);
    expect(await verifyRazorpaySignature(body, '', secret)).toBe(false);
    expect(await verifyRazorpaySignature(body, 'sig', '')).toBe(false);
  });
});

describe('sha256Hex / bytesToHex', () => {
  it('produces the known SHA-256 digest of "abc"', async () => {
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('encodes bytes as lowercase hex', () => {
    expect(bytesToHex(new Uint8Array([0, 15, 255]).buffer)).toBe('000fff');
  });
});
