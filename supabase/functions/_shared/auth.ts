// ---------------------------------------------------------------------------
// _shared/auth.ts — authentication + authorization helpers for Edge Functions.
//
// Rules enforced here:
//   * every protected function verifies the caller's JWT (Supabase client does
//     this at the transport level, but we re-check the payload server-side)
//   * admin checks read the role from the DATABASE, never from the request
//   * hook requests are authenticated by HMAC signature, not by a bearer token
//   * timing-safe comparisons everywhere a secret is verified
// ---------------------------------------------------------------------------

import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2';
import { timingSafeEqualHex, hmacSha256Hex, sha256Hex } from './crypto.ts';

export interface AuthContext {
  user: User;
  role: 'customer' | 'support' | 'admin' | 'super_admin';
}

/** Supabase client bound to the caller's JWT (RLS applies). */
export function userScopedClient(req: Request): SupabaseClient {
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) throw new AuthError('Missing authorization token', 401);
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } },
  );
}

/** Service-role client — bypasses RLS. Server-side use only. */
export function serviceClient(): SupabaseClient {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!key) throw new AuthError('Server misconfigured', 500);
  return createClient(Deno.env.get('SUPABASE_URL')!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
    this.name = 'AuthError';
  }
}

/**
 * Authenticate the caller and load their role from the database.
 * The role is NEVER read from a client-provided claim.
 */
export async function requireUser(req: Request): Promise<AuthContext> {
  const supabase = userScopedClient(req);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) throw new AuthError('Authentication required', 401);

  const svc = serviceClient();
  const { data: roleRow, error: roleError } = await svc
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    // Enum order is customer < support < admin < super_admin. Prefer the
    // highest role when an admin also has the trigger-created customer row.
    .order('role', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (roleError) {
    throw new AuthError('Unable to verify permissions', 500);
  }

  const role = (roleRow?.role ?? 'customer') as AuthContext['role'];
  return { user, role };
}

export async function requireAdmin(
  req: Request,
  opts: { allow?: Array<AuthContext['role']> } = {},
): Promise<AuthContext> {
  const ctx = await requireUser(req);
  const allowed = opts.allow ?? ['admin', 'super_admin'];
  if (!allowed.includes(ctx.role)) {
    throw new AuthError('Insufficient permissions', 403);
  }
  return ctx;
}

/**
 * Internal service-to-service calls use the service-role key as a bearer
 * token. Compare digests so the secret itself is never compared in a way that
 * leaks length or prefix information.
 */
export async function isServiceCaller(req: Request): Promise<boolean> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!token || !key) return false;
  return timingSafeEqualHex(await sha256Hex(token), await sha256Hex(key));
}

// ---------------------------------------------------------------------------
// Supabase Auth HTTP hook verification (send-auth-sms)
// ---------------------------------------------------------------------------

export interface HookPayload {
  raw_sms?: string;
  phone?: string;
  user_id?: string;
  event?: string;
  [k: string]: unknown;
}

/**
 * Verify the HMAC-SHA256 signature Supabase attaches to hook requests.
 * The signature is computed over the RAW request body with
 * SUPABASE_AUTH_HOOK_SECRET, so a caller cannot forge a valid request.
 */
export async function verifyHookSignature(req: Request, rawBody: string): Promise<boolean> {
  const secret = Deno.env.get('SUPABASE_AUTH_HOOK_SECRET');
  if (!secret) return false;

  const provided = req.headers.get('x-supabase-hook-signature');
  if (!provided) return false;

  const expected = await hmacSha256Hex(secret, rawBody);
  return timingSafeEqualHex(expected, provided);
}

/**
 * Extract the six-digit OTP that Supabase Auth generated, from the exact
 * message Supabase asked us to send. We never generate our own OTP.
 * Returns null when the message shape is unexpected (fail closed).
 */
export function extractOtpFromRawSms(rawSms: string): string | null {
  if (typeof rawSms !== 'string' || rawSms.length === 0) return null;
  // Supabase templates embed the code as a bare 6-digit token.
  const matches = rawSms.match(/\b(\d{6})\b/g);
  if (!matches || matches.length === 0) return null;
  return matches[matches.length - 1] ?? null;
}

export function isValidIndianPhone(phone: unknown): phone is string {
  return typeof phone === 'string' && /^\+91[6-9]\d{9}$/.test(phone);
}
