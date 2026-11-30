// ---------------------------------------------------------------------------
// CORS allowlist + safe JSON/error envelopes. There must never be a wildcard
// origin and no error body may leak internals.
// ---------------------------------------------------------------------------
import { describe, it, expect, beforeEach } from 'vitest';
import {
  corsHeaders,
  handleCors,
  jsonResponse,
  errorResponse,
  getAllowedOrigins,
  DEFAULT_ALLOWED_ORIGINS,
} from '../../supabase/functions/_shared/cors.ts';
import { setEnv } from '../env';

describe('getAllowedOrigins', () => {
  beforeEach(() => setEnv({ ALLOWED_ORIGINS: undefined }));

  it('falls back to the production + localhost defaults', () => {
    expect(getAllowedOrigins()).toEqual(DEFAULT_ALLOWED_ORIGINS);
    expect(getAllowedOrigins()).toContain('https://riddhitravels.in');
  });

  it('parses a custom comma-separated list and strips trailing slashes', () => {
    setEnv({ ALLOWED_ORIGINS: 'https://a.example/, https://b.example , not-a-url' });
    expect(getAllowedOrigins()).toEqual(['https://a.example', 'https://b.example']);
  });

  it('ignores javascript: and data: style entries', () => {
    setEnv({ ALLOWED_ORIGINS: 'javascript:alert(1), https://ok.example' });
    expect(getAllowedOrigins()).toEqual(['https://ok.example']);
  });
});

describe('corsHeaders', () => {
  beforeEach(() => setEnv({ ALLOWED_ORIGINS: undefined }));

  it('never returns a wildcard', () => {
    const headers = corsHeaders('https://riddhitravels.in');
    expect(headers['Access-Control-Allow-Origin']).not.toBe('*');
    expect(headers['Access-Control-Allow-Origin']).toBe('https://riddhitravels.in');
  });

  it('does not reflect an attacker origin', () => {
    const headers = corsHeaders('https://evil.example');
    expect(headers['Access-Control-Allow-Origin']).not.toContain('evil.example');
    expect(DEFAULT_ALLOWED_ORIGINS).toContain(headers['Access-Control-Allow-Origin']);
  });

  it('handles a null Origin (server-to-server callers)', () => {
    const headers = corsHeaders(null);
    expect(headers['Access-Control-Allow-Origin']).toBe(DEFAULT_ALLOWED_ORIGINS[0]);
    expect(headers['Vary']).toBe('Origin');
  });

  it('sets credentials to false and lists only the headers we use', () => {
    const headers = corsHeaders('https://riddhitravels.in');
    expect(headers['Access-Control-Allow-Credentials']).toBe('false');
    expect(headers['Access-Control-Allow-Headers']).not.toContain('*');
    expect(headers['Access-Control-Allow-Headers']).toContain('x-razorpay-signature');
    expect(headers['Access-Control-Allow-Headers']).toContain('x-supabase-hook-signature');
  });
});

describe('handleCors', () => {
  beforeEach(() => setEnv({ ALLOWED_ORIGINS: undefined }));

  it('answers OPTIONS preflight with 204', () => {
    const res = handleCors(new Request('https://example.com', { method: 'OPTIONS' }));
    expect(res).not.toBeNull();
    expect(res?.status).toBe(204);
  });

  it('returns null for real requests (handler continues)', () => {
    expect(handleCors(new Request('https://example.com', { method: 'POST' }))).toBeNull();
  });
});

describe('jsonResponse / errorResponse', () => {
  beforeEach(() => setEnv({ ALLOWED_ORIGINS: undefined }));

  it('sets nosniff + no-store on every response', () => {
    const res = jsonResponse({ ok: true }, 200, 'https://riddhitravels.in');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Content-Type')).toContain('application/json');
  });

  it('errorResponse wraps message + code without stack traces', async () => {
    const res = errorResponse('Something went wrong', 500, null, 'internal_error');
    expect(res.status).toBe(500);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ error: 'Something went wrong', code: 'internal_error' });
    expect(JSON.stringify(body)).not.toContain('at ');
    expect(JSON.stringify(body)).not.toContain('Error:');
  });

  it('allows extra headers (e.g. Retry-After)', () => {
    const res = jsonResponse({ error: 'slow down' }, 429, null, { 'Retry-After': '30' });
    expect(res.headers.get('Retry-After')).toBe('30');
    expect(res.status).toBe(429);
  });
});
