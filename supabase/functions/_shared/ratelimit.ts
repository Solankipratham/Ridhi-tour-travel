// ---------------------------------------------------------------------------
// _shared/ratelimit.ts — in-memory sliding-window rate limiter for
// sensitive Edge Function endpoints (OTP send, payment verify, login).
//
// Single-isolate limiter: adequate for per-instance throttling on top of
// Supabase Auth's own rate limits. For horizontal scaling, swap the store
// for an Upstash/Redis implementation — the interface stays the same.
// ---------------------------------------------------------------------------

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface Bucket {
  hits: number[];
}

const buckets = new Map<string, Bucket>();

// Safety valve so the map cannot grow unbounded under attack.
const MAX_BUCKETS = 50_000;

export function rateLimit(
  key: string,
  opts: { limit: number; windowMs: number; now?: number },
): RateLimitResult {
  const now = opts.now ?? Date.now();

  if (buckets.size > MAX_BUCKETS) {
    // Drop the oldest-looking buckets (cheap approximate sweep).
    const keys = [...buckets.keys()].slice(0, Math.floor(MAX_BUCKETS / 2));
    for (const k of keys) buckets.delete(k);
  }

  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { hits: [] };
    buckets.set(key, bucket);
  }

  const windowStart = now - opts.windowMs;
  bucket.hits = bucket.hits.filter((t) => t > windowStart);

  if (bucket.hits.length >= opts.limit) {
    const oldest = bucket.hits[0] ?? now;
    const retryAfterMs = oldest + opts.windowMs - now;
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
    };
  }

  bucket.hits.push(now);
  return {
    allowed: true,
    remaining: opts.limit - bucket.hits.length,
    retryAfterSeconds: 0,
  };
}

/** Test helper — clear all state. */
export function resetRateLimits(): void {
  buckets.clear();
}

/** Derive a rate-limit key from an IP + purpose (never store raw PII). */
export function clientKey(req: Request, purpose: string): string {
  const fwd = req.headers.get('x-forwarded-for');
  const ip = (fwd ? fwd.split(',')[0]?.trim() : req.headers.get('x-real-ip')) ?? 'unknown';
  return `${purpose}:${ip}`;
}
