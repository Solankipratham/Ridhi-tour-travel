// ---------------------------------------------------------------------------
// Auth helpers: hook signature verification, OTP extraction (never generated
// client-side), phone validation, and database-driven role checks.
// ---------------------------------------------------------------------------
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { hmacSha256Hex } from '../../supabase/functions/_shared/crypto.ts';
import { fakeSupabase } from '../helpers';
import { setEnv } from '../env';

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => fakeSupabase.createClient(),
}));

import {
  verifyHookSignature,
  extractOtpFromRawSms,
  isValidIndianPhone,
  requireUser,
  requireAdmin,
  AuthError,
} from '../../supabase/functions/_shared/auth.ts';

const RAW_BODY = JSON.stringify({
  event: 'send_sms_otp',
  phone: '+919876543210',
  raw_sms: 'Your Riddhi verification code is 482913',
});

function hookRequest(signature: string | null): Request {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (signature !== null) headers['x-supabase-hook-signature'] = signature;
  return new Request('https://test-project.supabase.co/functions/v1/send-auth-sms', {
    method: 'POST',
    headers,
    body: RAW_BODY,
  });
}

describe('verifyHookSignature', () => {
  beforeEach(() => {
    setEnv({ SUPABASE_AUTH_HOOK_SECRET: 'hook-secret' });
    fakeSupabase.reset();
  });

  it('accepts a signature computed over the RAW body with the hook secret', async () => {
    const sig = await hmacSha256Hex('hook-secret', RAW_BODY);
    expect(await verifyHookSignature(hookRequest(sig), RAW_BODY)).toBe(true);
  });

  it('rejects a signature for a tampered body', async () => {
    const sig = await hmacSha256Hex('hook-secret', RAW_BODY);
    expect(await verifyHookSignature(hookRequest(sig), `${RAW_BODY}x`)).toBe(false);
  });

  it('rejects a missing signature header', async () => {
    expect(await verifyHookSignature(hookRequest(null), RAW_BODY)).toBe(false);
  });

  it('fails closed when the secret is not configured', async () => {
    setEnv({ SUPABASE_AUTH_HOOK_SECRET: undefined });
    const sig = await hmacSha256Hex('hook-secret', RAW_BODY);
    expect(await verifyHookSignature(hookRequest(sig), RAW_BODY)).toBe(false);
  });
});

describe('extractOtpFromRawSms', () => {
  it('extracts the 6-digit code Supabase generated', () => {
    expect(extractOtpFromRawSms('Your Riddhi verification code is 482913')).toBe('482913');
  });

  it('fails closed when no 6-digit token exists', () => {
    expect(extractOtpFromRawSms('no code here')).toBeNull();
    expect(extractOtpFromRawSms('')).toBeNull();
    expect(extractOtpFromRawSms(undefined as unknown as string)).toBeNull();
  });

  it('never invents a code when multiple tokens exist — returns the last one only', () => {
    expect(extractOtpFromRawSms('ref 123456 code 654321')).toBe('654321');
  });

  it('does not match 5- or 7-digit runs', () => {
    expect(extractOtpFromRawSms('order 1234567 complete')).toBeNull();
    expect(extractOtpFromRawSms('call 12345 now')).toBeNull();
  });
});

describe('isValidIndianPhone', () => {
  it('accepts E.164 Indian mobiles', () => {
    expect(isValidIndianPhone('+919876543210')).toBe(true);
    expect(isValidIndianPhone('+916123456789')).toBe(true);
  });

  it('rejects everything else', () => {
    expect(isValidIndianPhone('9876543210')).toBe(false); // missing +91
    expect(isValidIndianPhone('+915876543210')).toBe(false); // invalid leading digit
    expect(isValidIndianPhone('+9198765432100')).toBe(false); // too long
    expect(isValidIndianPhone(null)).toBe(false);
    expect(isValidIndianPhone(9876543210)).toBe(false);
  });
});

describe('requireUser / requireAdmin (role from the DATABASE, not the JWT)', () => {
  beforeEach(() => {
    fakeSupabase.reset();
    fakeSupabase.authUser = { id: 'user-1' };
    fakeSupabase.authError = null;
  });

  const bearer = (token: string): Request =>
    new Request('https://example.com', { headers: { Authorization: `Bearer ${token}` } });

  it('rejects a request with no authorization header', async () => {
    await expect(requireUser(new Request('https://example.com'))).rejects.toBeInstanceOf(AuthError);
    await expect(requireUser(new Request('https://example.com'))).rejects.toMatchObject({ status: 401 });
  });

  it('rejects an unverifiable JWT', async () => {
    fakeSupabase.authError = { message: 'invalid token' };
    fakeSupabase.authUser = null;
    await expect(requireUser(bearer('bad'))).rejects.toMatchObject({ status: 401 });
  });

  it('defaults to the customer role when no user_roles row exists', async () => {
    fakeSupabase.on('user_roles', () => ({ data: null, error: null }));
    const ctx = await requireUser(bearer('good'));
    expect(ctx.role).toBe('customer');
    expect(ctx.user.id).toBe('user-1');
  });

  it('requireAdmin refuses a customer even with a valid session (403)', async () => {
    fakeSupabase.on('user_roles', () => ({ data: { role: 'customer' }, error: null }));
    await expect(requireAdmin(bearer('good'))).rejects.toMatchObject({ status: 403 });
  });

  it('requireAdmin refuses support staff not on the allow-list', async () => {
    fakeSupabase.on('user_roles', () => ({ data: { role: 'support' }, error: null }));
    await expect(
      requireAdmin(bearer('good'), { allow: ['admin', 'super_admin'] }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('requireAdmin accepts an admin role', async () => {
    fakeSupabase.on('user_roles', () => ({ data: { role: 'admin' }, error: null }));
    const ctx = await requireAdmin(bearer('good'));
    expect(ctx.role).toBe('admin');
  });

  it('requireAdmin accepts a super_admin role', async () => {
    fakeSupabase.on('user_roles', () => ({ data: { role: 'super_admin' }, error: null }));
    const ctx = await requireAdmin(bearer('good'));
    expect(ctx.role).toBe('super_admin');
  });

  it('treats a role lookup failure as a server error, not a silent allow', async () => {
    fakeSupabase.on('user_roles', () => ({ data: null, error: { message: 'db down' } }));
    await expect(requireAdmin(bearer('good'))).rejects.toMatchObject({ status: 500 });
  });

  it('reads the role via the service-role client (bypasses RLS), never a client claim', async () => {
    fakeSupabase.on('user_roles', () => ({ data: { role: 'admin' }, error: null }));
    await requireAdmin(bearer('good'));
    const roleOps = fakeSupabase.opsFor('user_roles');
    expect(roleOps.length).toBeGreaterThan(0);
    expect(roleOps[0]?.table).toBe('user_roles');
  });

  it('orders roles highest-first so an admin row cannot be hidden by a customer row', async () => {
    fakeSupabase.on('user_roles', () => ({ data: { role: 'admin' }, error: null }));
    await requireAdmin(bearer('good'));
    const roleOp = fakeSupabase.opsFor('user_roles')[0];
    expect(roleOp?.filters).toContainEqual(['order:role', { ascending: false }]);
  });
});
