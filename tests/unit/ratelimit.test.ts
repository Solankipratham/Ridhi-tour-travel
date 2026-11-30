// ---------------------------------------------------------------------------
// Sliding-window rate limiter used to throttle OTP sends, payment verification
// and booking creation.
// ---------------------------------------------------------------------------
import { describe, it, expect, beforeEach } from 'vitest';
import {
  rateLimit,
  resetRateLimits,
  clientKey,
} from '../../supabase/functions/_shared/ratelimit.ts';

beforeEach(() => resetRateLimits());

describe('rateLimit', () => {
  const opts = { limit: 3, windowMs: 60_000 };

  it('allows requests up to the limit', () => {
    const now = 1_000_000;
    expect(rateLimit('a', { ...opts, now }).allowed).toBe(true);
    expect(rateLimit('a', { ...opts, now: now + 1 }).allowed).toBe(true);
    expect(rateLimit('a', { ...opts, now: now + 2 }).allowed).toBe(true);
  });

  it('blocks the request after the limit and reports retry-after', () => {
    const now = 2_000_000;
    for (let i = 0; i < 3; i++) rateLimit('b', { ...opts, now: now + i });
    const blocked = rateLimit('b', { ...opts, now: now + 3 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('slides the window: old hits expire', () => {
    const now = 3_000_000;
    for (let i = 0; i < 3; i++) rateLimit('c', { ...opts, now: now + i });
    expect(rateLimit('c', { ...opts, now: now + 3 }).allowed).toBe(false);
    // Jump past the window — the earlier hits are forgotten.
    expect(rateLimit('c', { ...opts, now: now + 61_000 }).allowed).toBe(true);
  });

  it('keeps buckets isolated per key', () => {
    const now = 4_000_000;
    for (let i = 0; i < 3; i++) rateLimit('d', { ...opts, now: now + i });
    expect(rateLimit('d', { ...opts, now }).allowed).toBe(false);
    expect(rateLimit('e', { ...opts, now }).allowed).toBe(true);
  });

  it('resetRateLimits clears all state', () => {
    const now = 5_000_000;
    for (let i = 0; i < 3; i++) rateLimit('f', { ...opts, now: now + i });
    resetRateLimits();
    expect(rateLimit('f', { ...opts, now }).allowed).toBe(true);
  });
});

describe('clientKey', () => {
  it('uses the first x-forwarded-for hop', () => {
    const req = new Request('https://example.com', {
      headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' },
    });
    expect(clientKey(req, 'otp')).toBe('otp:203.0.113.7');
  });

  it('falls back to x-real-ip then "unknown"', () => {
    const withReal = new Request('https://example.com', { headers: { 'x-real-ip': '198.51.100.4' } });
    expect(clientKey(withReal, 'otp')).toBe('otp:198.51.100.4');

    const bare = new Request('https://example.com');
    expect(clientKey(bare, 'otp')).toBe('otp:unknown');
  });

  it('scopes keys by purpose so limits cannot cross-talk', () => {
    const req = new Request('https://example.com', { headers: { 'x-forwarded-for': '1.2.3.4' } });
    expect(clientKey(req, 'otp')).not.toBe(clientKey(req, 'login'));
  });
});
