// ---------------------------------------------------------------------------
// customer-registration — OTP-first public registration.
//
// Flow:
//   1. action=request -> validate details, reject duplicate accounts, create a
//      short-lived hashed OTP record and email the six-digit code.
//   2. action=verify  -> verify the code first, then create the CONFIRMED
//      Supabase Auth user with the password submitted only at this step.
//
// Security:
//   * verify_jwt = false by design; every input is schema-validated.
//   * the OTP record contains only a salted SHA-256 hash, never the OTP.
//   * the password is never written to a table, log or response.
//   * duplicate checks and user creation use the service-role key server-side.
//   * profile-less auth identities left by an older partial deletion are
//     removed only after the email OTP is verified, so the same email/phone
//     can be used for a fresh account.
//   * the existing on_auth_user_created trigger creates the customer profile
//     and role after the verified Auth user is created.
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { AuthError, serviceClient } from '../_shared/auth.ts';
import {
  parseOrThrow,
  customerRegistrationSchema,
  ValidationError,
  type CustomerRegistrationRequestInput,
  type CustomerRegistrationVerifyInput,
} from '../_shared/validation.ts';
import { rateLimit, clientKey } from '../_shared/ratelimit.ts';
import { sha256Hex, timingSafeEqualHex } from '../_shared/crypto.ts';
import {
  getSiteUrl,
  getSupportEmail,
  renderEmail,
  sendRenderedEmail,
} from '../_shared/email.ts';
import { finalizeEmailLog, queueEmailLog } from '../_shared/email-delivery.ts';
import { logger } from '../_shared/log.ts';

const SCOPE = 'customer-registration';
const TABLE = 'customer_registration_otps';
const OTP_TTL_SECONDS = 5 * 60;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 5;

interface PendingRegistrationRow {
  id: string;
  email: string;
  phone: string;
  full_name: string;
  notification_pref: 'sms' | 'email' | 'both';
  otp_hash: string;
  otp_salt: string;
  expires_at: string;
  attempts: number;
  max_attempts: number;
}

function randomHex(bytes: number): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return [...buffer].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function generateOtp(): string {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return String((buffer[0] ?? 0) % 1_000_000).padStart(6, '0');
}

async function hashOtp(salt: string, token: string): Promise<string> {
  return sha256Hex(`${salt}:${token}`);
}

function rateLimited(
  origin: string | null,
  retryAfter: number,
  code = 'rate_limited',
  metadata: { expiresAt?: string; serverNow?: string; resendAfter?: number } = {},
): Response {
  return jsonResponse(
    { error: 'Too many requests', code, retryAfter, ...metadata },
    429,
    origin,
    { 'Retry-After': String(retryAfter) },
  );
}

interface IdentityStatus {
  /** Auth user ids matching the email/phone, including profile-less orphans. */
  userIds: string[];
  /** True when at least one matching identity still has a public.profiles row. */
  hasProfile: boolean;
  error: unknown | null;
}

/**
 * Look up an identity without exposing auth data to the client. The 0026 RPC is
 * service-role-only; if it is not deployed yet we fall back to the previous
 * boolean check so registration keeps working.
 */
async function lookupIdentity(
  svc: ReturnType<typeof serviceClient>,
  email: string,
  phone: string | null,
): Promise<IdentityStatus> {
  const { data, error } = await svc.rpc('auth_identity_user_ids', {
    p_email: email,
    p_phone: phone,
  });

  if (error) {
    const fallback = await svc.rpc('auth_identity_exists', {
      p_email: email,
      p_phone: phone,
    });
    if (fallback.error) return { userIds: [], hasProfile: false, error: fallback.error };
    return { userIds: [], hasProfile: Boolean(fallback.data), error: null };
  }

  const ids = (Array.isArray(data) ? data : []).filter(
    (value): value is string => typeof value === 'string' && value.length > 0,
  );
  if (ids.length === 0) return { userIds: [], hasProfile: false, error: null };

  const { data: profiles, error: profileError } = await svc
    .from('profiles')
    .select('id')
    .in('id', ids);
  if (profileError) return { userIds: ids, hasProfile: false, error: profileError };

  return {
    userIds: ids,
    hasProfile: (profiles ?? []).length > 0,
    error: null,
  };
}

async function handleRequest(
  input: CustomerRegistrationRequestInput,
  req: Request,
  origin: string | null,
): Promise<Response> {
  const supabase = serviceClient();

  const ipLimit = rateLimit(clientKey(req, `${SCOPE}:request:ip`), {
    limit: 20,
    windowMs: 10 * 60_000,
  });
  if (!ipLimit.allowed) return rateLimited(origin, ipLimit.retryAfterSeconds);

  // Duplicate validation happens on the server, after the frontend's friendly
  // pre-check, so it cannot be bypassed by calling the function directly.
  const identity = await lookupIdentity(supabase, input.email, input.phone);
  if (identity.error) {
    logger.error(SCOPE, 'identity lookup failed', {});
    return errorResponse('Could not verify your details. Please try again.', 500, origin, 'lookup_failed');
  }
  if (identity.hasProfile) {
    return errorResponse(
      'An account already exists with this email or mobile number. Please sign in.',
      409,
      origin,
      'duplicate_identity',
    );
  }

  const { data: pendingData, error: pendingError } = await supabase
    .from(TABLE)
    .select('last_sent_at, expires_at')
    .eq('email', input.email)
    .maybeSingle();
  if (pendingError) {
    logger.error(SCOPE, 'pending lookup failed', { code: pendingError.code ?? null });
    return errorResponse('Could not start registration. Please try again.', 500, origin, 'pending_lookup_failed');
  }

  if (pendingData?.last_sent_at) {
    const elapsedMs = Date.now() - new Date(String(pendingData.last_sent_at)).getTime();
    const remaining = RESEND_COOLDOWN_SECONDS - Math.floor(elapsedMs / 1000);
    if (remaining > 0) {
      // The previous code is still valid, so the UI can continue to the OTP
      // screen while showing the resend timer.
      return rateLimited(origin, Math.min(remaining, RESEND_COOLDOWN_SECONDS), 'resend_cooldown', {
        expiresAt: String(pendingData.expires_at),
        serverNow: new Date().toISOString(),
        resendAfter: Math.min(remaining, RESEND_COOLDOWN_SECONDS),
      });
    }
  }

  const emailHash = await sha256Hex(input.email);
  const recipientLimit = rateLimit(`${SCOPE}:request:${emailHash}`, {
    limit: 5,
    windowMs: 10 * 60_000,
  });
  if (!recipientLimit.allowed) return rateLimited(origin, recipientLimit.retryAfterSeconds);

  const token = generateOtp();
  const salt = randomHex(16);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_SECONDS * 1000);

  const { error: upsertError } = await supabase.from(TABLE).upsert(
    {
      email: input.email,
      phone: input.phone,
      full_name: input.fullName,
      notification_pref: input.notificationPref,
      otp_hash: await hashOtp(salt, token),
      otp_salt: salt,
      expires_at: expiresAt.toISOString(),
      attempts: 0,
      max_attempts: MAX_ATTEMPTS,
      last_sent_at: now.toISOString(),
      updated_at: now.toISOString(),
    },
    { onConflict: 'email' },
  );
  if (upsertError) {
    logger.error(SCOPE, 'pending write failed', { code: upsertError.code ?? null });
    return errorResponse('Could not start registration. Please try again.', 500, origin, 'pending_write_failed');
  }

  const rendered = renderEmail('signup_otp', {
    name: input.fullName,
    otp: token,
    otpExpiresIn: `${OTP_TTL_SECONDS / 60} minutes`,
    siteUrl: getSiteUrl(),
    supportEmail: getSupportEmail(),
  });

  const queued = await queueEmailLog(supabase, {
    recipientEmail: input.email,
    emailType: 'signup_otp',
    subject: rendered.subject,
    metadata: { source: 'customer_registration' },
  });

  const result = await sendRenderedEmail({
    to: input.email,
    rendered,
    tag: 'registration-otp',
    idempotencyKey: queued.id ?? undefined,
  });

  await finalizeEmailLog(supabase, {
    logId: queued.id,
    ok: result.ok,
    providerMessageId: result.id ?? null,
    error: result.error ?? null,
    emailType: 'signup_otp',
  });

  if (!result.ok) {
    // No code reached the customer, so remove the pending row and allow a
    // retry without waiting for the resend cooldown.
    await supabase.from(TABLE).delete().eq('email', input.email);
    return errorResponse(
      'We could not send the verification email. Please try again.',
      502,
      origin,
      'email_delivery_failed',
    );
  }

  return jsonResponse(
    {
      ok: true,
      expiresIn: OTP_TTL_SECONDS,
      expiresAt: expiresAt.toISOString(),
      serverNow: now.toISOString(),
      resendAfter: RESEND_COOLDOWN_SECONDS,
    },
    200,
    origin,
  );
}

async function handleVerify(
  input: CustomerRegistrationVerifyInput,
  req: Request,
  origin: string | null,
): Promise<Response> {
  const supabase = serviceClient();

  const ipLimit = rateLimit(clientKey(req, `${SCOPE}:verify:ip`), {
    limit: 30,
    windowMs: 10 * 60_000,
  });
  if (!ipLimit.allowed) return rateLimited(origin, ipLimit.retryAfterSeconds);

  const emailHash = await sha256Hex(input.email);
  const recipientLimit = rateLimit(`${SCOPE}:verify:${emailHash}`, {
    limit: 10,
    windowMs: 10 * 60_000,
  });
  if (!recipientLimit.allowed) return rateLimited(origin, recipientLimit.retryAfterSeconds);

  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('email', input.email)
    .maybeSingle();
  if (error) {
    logger.error(SCOPE, 'pending read failed', { code: error.code ?? null });
    return errorResponse('Could not verify your code. Please try again.', 500, origin, 'pending_read_failed');
  }

  const pending = data as PendingRegistrationRow | null;
  if (!pending) {
    return errorResponse(
      'That code is invalid or has expired. Request a new one.',
      400,
      origin,
      'otp_expired',
    );
  }

  if (new Date(pending.expires_at).getTime() <= Date.now()) {
    await supabase.from(TABLE).delete().eq('id', pending.id);
    return errorResponse(
      'That code has expired. Request a new one.',
      400,
      origin,
      'otp_expired',
    );
  }

  if (pending.attempts >= pending.max_attempts) {
    await supabase.from(TABLE).delete().eq('id', pending.id);
    return errorResponse(
      'Too many incorrect codes. Request a new code.',
      429,
      origin,
      'too_many_attempts',
    );
  }

  const expected = await hashOtp(pending.otp_salt, input.token);
  if (!timingSafeEqualHex(expected, pending.otp_hash)) {
    const attempts = pending.attempts + 1;
    if (attempts >= pending.max_attempts) {
      await supabase.from(TABLE).delete().eq('id', pending.id);
      return errorResponse(
        'Too many incorrect codes. Request a new code.',
        429,
        origin,
        'too_many_attempts',
      );
    }

    await supabase
      .from(TABLE)
      .update({ attempts, updated_at: new Date().toISOString() })
      .eq('id', pending.id);
    return errorResponse('Incorrect code. Please check and try again.', 400, origin, 'invalid_otp');
  }

  // Re-check at the final step in case another registration completed while
  // this OTP was outstanding.
  const identity = await lookupIdentity(supabase, input.email, pending.phone);
  if (identity.error) {
    logger.error(SCOPE, 'verify identity lookup failed', {});
    return errorResponse('Could not verify your details. Please try again.', 500, origin, 'lookup_failed');
  }
  if (identity.hasProfile) {
    await supabase.from(TABLE).delete().eq('id', pending.id);
    return errorResponse(
      'An account already exists with this email or mobile number. Please sign in.',
      409,
      origin,
      'duplicate_identity',
    );
  }

  // A previous partial deletion may have left auth.users rows without a
  // profile. The customer just proved control of the email, so remove those
  // orphaned identities before creating the fresh confirmed account.
  for (const orphanId of identity.userIds) {
    const { error: orphanError } = await supabase.auth.admin.deleteUser(orphanId);
    if (orphanError) {
      logger.error(SCOPE, 'orphan identity removal failed', { code: orphanError.code ?? null });
      return errorResponse(
        'Your code was verified, but the account could not be created. Please try again.',
        502,
        origin,
        'account_create_failed',
      );
    }

    const { error: auditError } = await supabase.from('audit_logs').insert({
      actor_id: null,
      actor_role: 'system',
      action: 'customer.registration_orphan_removed',
      entity_type: 'user',
      entity_id: orphanId,
      metadata: { source: 'customer_registration' },
    });
    if (auditError) logger.warn(SCOPE, 'orphan audit write failed', { code: auditError.code ?? null });
  }

  // The email OTP has been verified. Only now is the confirmed Auth user
  // created; the trigger seeds the profile and the customer role.
  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email: pending.email,
    password: input.password,
    email_confirm: true,
    user_metadata: {
      full_name: pending.full_name,
      phone: pending.phone,
      notification_pref: pending.notification_pref,
      signup_source: 'website_otp',
    },
  });

  if (createError || !created.user) {
    const code = String(createError?.code ?? '').toLowerCase();
    const message = String(createError?.message ?? '').toLowerCase();
    const duplicate =
      code === 'email_exists' ||
      code === 'user_already_exists' ||
      message.includes('already exists') ||
      message.includes('already registered');

    if (duplicate) {
      await supabase.from(TABLE).delete().eq('id', pending.id);
      return errorResponse(
        'An account already exists with this email or mobile number. Please sign in.',
        409,
        origin,
        'duplicate_identity',
      );
    }

    if (code === 'weak_password' || message.includes('weak password')) {
      await supabase.from(TABLE).delete().eq('id', pending.id);
      return errorResponse(
        'Choose a stronger password and start registration again.',
        400,
        origin,
        'weak_password',
      );
    }

    logger.error(SCOPE, 'user creation failed', { code: code || null });
    return errorResponse(
      'Your code was verified, but the account could not be created. Please try again.',
      502,
      origin,
      'account_create_failed',
    );
  }

  await supabase.from(TABLE).delete().eq('id', pending.id);

  logger.info(SCOPE, 'registration completed', { userId: created.user.id });
  return jsonResponse({ ok: true, userId: created.user.id }, 200, origin);
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const origin = req.headers.get('Origin');
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405, origin, 'method_not_allowed');
  }

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return errorResponse('Malformed JSON', 400, origin, 'malformed_json');
    }

    const input = parseOrThrow(customerRegistrationSchema, body);
    return input.action === 'request'
      ? await handleRequest(input, req, origin)
      : await handleVerify(input, req, origin);
  } catch (error) {
    if (error instanceof ValidationError) {
      return errorResponse(
        error.issues[0] ?? 'Please check your details and try again.',
        400,
        origin,
        'validation_failed',
      );
    }
    if (error instanceof AuthError) {
      logger.error(SCOPE, 'service configuration error', { status: error.status });
      return errorResponse('Registration is temporarily unavailable.', 500, origin, 'server_error');
    }
    logger.error(SCOPE, 'unhandled error', { err: (error as Error).name });
    return errorResponse('Something went wrong. Please try again.', 500, origin, 'internal_error');
  }
});
