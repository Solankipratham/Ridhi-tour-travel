// @vitest-environment jsdom
// ---------------------------------------------------------------------------
// Auth context flows that MUST use real Supabase Auth:
//  - login OTP never creates a user (shouldCreateUser: false)
//  - registration sends profile details first, keeps the password in memory,
//    and creates/signs in the user only after the OTP is verified
//  - recovery uses resetPasswordForEmail(), verify type `recovery`
//  - linking resends reissue updateUser() / email_change OTPs
//  - malformed OTPs are rejected before any network call
// ---------------------------------------------------------------------------
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

const mocks = vi.hoisted(() => {
  type Builder = {
    select: () => Builder;
    update: (values: Record<string, unknown>) => Builder;
    eq: () => Builder;
    order: () => Builder;
    limit: () => Builder;
    maybeSingle: () => Promise<{ data: null; error: null }>;
  };
  type AuthError = { message: string; code?: string; status?: number } | null;
  type LiveUser = { id: string; email?: string; new_email?: string };
  type UserResult = { data: { user: LiveUser | null }; error: AuthError };

  const auth = {
    getSession: vi.fn(
      async (): Promise<{ data: { session: { user: { id: string } } | null }; error: null }> => ({
        data: { session: null },
        error: null,
      }),
    ),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    getUser: vi.fn(async (): Promise<UserResult> => ({
      data: { user: { id: 'user-1', email: 'asha@example.com' } },
      error: null,
    })),
    signInWithOtp: vi.fn(async () => ({ error: null as AuthError })),
    signInWithPassword: vi.fn(async () => ({ error: null as AuthError })),
    updateUser: vi.fn(async () => ({ error: null as AuthError })),
    resend: vi.fn(async () => ({ error: null as AuthError })),
    verifyOtp: vi.fn(async () => ({ error: null as AuthError })),
    resetPasswordForEmail: vi.fn(async () => ({ error: null as AuthError })),
    signOut: vi.fn(async () => ({ error: null as AuthError })),
  };
  const rpc = vi.fn(async () => ({ data: true as unknown, error: null as AuthError }));
  const functions = {
    invoke: vi.fn(async (
      _name: string,
      _options: { body: Record<string, unknown> },
    ) => ({
      data: { ok: true, userId: 'user-1' } as unknown,
      error: null as { message: string; code?: string; context?: { json: () => Promise<unknown> } } | null,
    })),
  };
  const profileUpdates: Array<Record<string, unknown>> = [];
  const from = vi.fn((): Builder => {
    const builder: Builder = {
      select: () => builder,
      update: (values) => {
        profileUpdates.push(values);
        return builder;
      },
      eq: () => builder,
      order: () => builder,
      limit: () => builder,
      maybeSingle: async () => ({ data: null, error: null }),
    };
    return builder;
  });
  return { auth, rpc, functions, from, profileUpdates };
});

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: mocks.auth,
    rpc: mocks.rpc,
    functions: mocks.functions,
    from: mocks.from,
  }),
}));

import {
  AuthProvider,
  RESEND_COOLDOWN_SECONDS,
  useAuth,
} from '@/context/AuthContext';
import { NO_ACCOUNT_EMAIL_MESSAGE, NO_ACCOUNT_PHONE_MESSAGE } from '@/lib/authMessages';

const ORIGIN = window.location.origin;
const PASSWORD = 'StrongPass1';

async function renderAuth() {
  const hook = renderHook(() => useAuth(), { wrapper: AuthProvider });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

describe('AuthContext real Supabase flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.profileUpdates.length = 0;
    mocks.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'asha@example.com' } },
      error: null,
    });
    mocks.auth.signInWithOtp.mockResolvedValue({ error: null });
    mocks.auth.signInWithPassword.mockResolvedValue({ error: null });
    mocks.auth.updateUser.mockResolvedValue({ error: null });
    mocks.auth.resend.mockResolvedValue({ error: null });
    mocks.auth.verifyOtp.mockResolvedValue({ error: null });
    mocks.auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    mocks.functions.invoke.mockResolvedValue({
      data: { ok: true, userId: 'user-1' },
      error: null,
    });
  });

  it('sets a 60-second resend cooldown to match the server frequency limit', () => {
    expect(RESEND_COOLDOWN_SECONDS).toBe(60);
  });

  it('email login OTP must not create an account', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      expect(await result.current.signInWithEmail('  ASHA@Example.com ')).toEqual({ error: null });
    });
    expect(mocks.auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'asha@example.com',
      options: { shouldCreateUser: false, emailRedirectTo: `${ORIGIN}/verify-otp` },
    });
  });

  it('phone login OTP must not create an account', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      expect(await result.current.signInWithPhone('98765 43210')).toEqual({ error: null });
    });
    expect(mocks.auth.signInWithOtp).toHaveBeenCalledWith({
      phone: '+919876543210',
      options: { shouldCreateUser: false },
    });
  });

  it('shows the exact no-account message for an unknown email', async () => {
    mocks.auth.signInWithOtp.mockResolvedValueOnce({ error: { message: 'User not found' } });
    const { result } = await renderAuth();
    await act(async () => {
      const res = await result.current.signInWithEmail('nobody@example.com');
      expect(res.error).toBe(NO_ACCOUNT_EMAIL_MESSAGE);
    });
  });

  it('shows the exact no-account message for an unknown mobile', async () => {
    mocks.auth.signInWithOtp.mockResolvedValueOnce({ error: { message: 'User not found' } });
    const { result } = await renderAuth();
    await act(async () => {
      const res = await result.current.signInWithPhone('9876543210');
      expect(res.error).toBe(NO_ACCOUNT_PHONE_MESSAGE);
    });
  });

  it('registration requests an OTP with profile details only and keeps the password in memory', async () => {
    const serverNow = '2026-01-02T03:04:05.000Z';
    const expiresAt = '2026-01-02T03:09:05.000Z';
    mocks.functions.invoke.mockResolvedValueOnce({
      data: { ok: true, expiresAt, serverNow, resendAfter: 60 },
      error: null,
    });
    const { result } = await renderAuth();
    await act(async () => {
      const res = await result.current.startCustomerRegistration({
        fullName: 'Asha Patel',
        email: 'ASHA@Example.com',
        phone: '98765 43210',
        password: PASSWORD,
        notificationPref: 'both',
      });
      expect(res).toEqual({
        error: null,
        rateLimited: false,
        retryAfterSeconds: undefined,
        expiresAt,
        serverNow,
        resendAfterSeconds: 60,
      });
    });

    expect(mocks.functions.invoke).toHaveBeenCalledWith('customer-registration', {
      body: {
        action: 'request',
        fullName: 'Asha Patel',
        email: 'asha@example.com',
        phone: '+919876543210',
        notificationPref: 'both',
      },
    });
    expect(JSON.stringify(mocks.functions.invoke.mock.calls[0]?.[1])).not.toContain(PASSWORD);
    expect(result.current.pendingRegistrationEmail).toBe('asha@example.com');
    expect(mocks.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('lets registration continue when the OTP request is inside the resend cooldown', async () => {
    mocks.functions.invoke.mockResolvedValueOnce({
      data: {
        error: 'Too many requests',
        code: 'resend_cooldown',
        retryAfter: 42,
        expiresAt: '2026-01-02T03:09:05.000Z',
        serverNow: '2026-01-02T03:04:23.000Z',
        resendAfter: 42,
      },
      error: null,
    });

    const { result } = await renderAuth();
    await act(async () => {
      const res = await result.current.startCustomerRegistration({
        fullName: 'Asha Patel',
        email: 'asha@example.com',
        phone: '9876543210',
        password: PASSWORD,
        notificationPref: 'email',
      });
      expect(res).toEqual({
        error: null,
        rateLimited: true,
        retryAfterSeconds: 42,
        expiresAt: '2026-01-02T03:09:05.000Z',
        serverNow: '2026-01-02T03:04:23.000Z',
        resendAfterSeconds: 42,
      });
    });
    expect(result.current.pendingRegistrationEmail).toBe('asha@example.com');
  });

  it('reads cooldown and actual expiry metadata from a non-2xx Edge Function response', async () => {
    const expiresAt = '2026-01-02T03:09:05.000Z';
    const serverNow = '2026-01-02T03:04:23.000Z';
    mocks.functions.invoke.mockResolvedValueOnce({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        code: 'FunctionsHttpError',
        context: {
          json: async () => ({
            error: 'Too many requests',
            code: 'resend_cooldown',
            retryAfter: 42,
            expiresAt,
            serverNow,
            resendAfter: 42,
          }),
        },
      },
    });

    const { result } = await renderAuth();
    await act(async () => {
      const response = await result.current.startCustomerRegistration({
        fullName: 'Asha Patel',
        email: 'asha@example.com',
        phone: '9876543210',
        password: PASSWORD,
        notificationPref: 'email',
      });
      expect(response).toEqual({
        error: null,
        rateLimited: true,
        retryAfterSeconds: 42,
        expiresAt,
        serverNow,
        resendAfterSeconds: 42,
      });
    });
  });

  it('registration rejects invalid fields and weak passwords before any network call', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      const res = await result.current.startCustomerRegistration({
        fullName: 'A',
        email: 'bad',
        phone: '123',
        password: 'short',
        notificationPref: 'email',
      });
      expect(res.error).toBe('Please enter your full name.');
    });
    expect(mocks.functions.invoke).not.toHaveBeenCalled();

    await act(async () => {
      const res = await result.current.startCustomerRegistration({
        fullName: 'Asha Patel',
        email: 'asha@example.com',
        phone: '9876543210',
        password: 'short',
        notificationPref: 'email',
      });
      expect(res.error).toContain('between 8 and 72 characters');
    });
    expect(mocks.functions.invoke).not.toHaveBeenCalled();
  });

  it('verifies the OTP before creating the account, signing in and saving the profile', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      await result.current.startCustomerRegistration({
        fullName: 'Asha Patel',
        email: 'ASHA@Example.com',
        phone: '98765 43210',
        password: PASSWORD,
        notificationPref: 'both',
      });
    });

    await act(async () => {
      const res = await result.current.completeCustomerRegistration({
        email: 'ASHA@Example.com',
        token: '123456',
      });
      expect(res).toEqual({ error: null, userId: 'user-1' });
    });

    expect(mocks.functions.invoke).toHaveBeenNthCalledWith(2, 'customer-registration', {
      body: {
        action: 'verify',
        email: 'asha@example.com',
        token: '123456',
        password: PASSWORD,
      },
    });
    expect(mocks.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'asha@example.com',
      password: PASSWORD,
    });
    expect(mocks.profileUpdates).toContainEqual({
      full_name: 'Asha Patel',
      notification_pref: 'both',
    });
    expect(result.current.pendingRegistrationEmail).toBeNull();
  });

  it('does not attempt account creation when the in-memory registration draft is missing', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      const res = await result.current.completeCustomerRegistration({
        email: 'asha@example.com',
        token: '123456',
      });
      expect(res.error).toBe(
        'Your registration details are no longer available. Please register again.',
      );
    });
    expect(mocks.functions.invoke).not.toHaveBeenCalled();
    expect(mocks.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('rejects a malformed registration OTP before calling the backend', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      await result.current.startCustomerRegistration({
        fullName: 'Asha Patel',
        email: 'asha@example.com',
        phone: '9876543210',
        password: PASSWORD,
        notificationPref: 'email',
      });
    });

    await act(async () => {
      expect(
        await result.current.completeCustomerRegistration({
          email: 'asha@example.com',
          token: '123',
        }),
      ).toEqual({ error: 'Enter the 6-digit code' });
    });
    expect(mocks.functions.invoke).toHaveBeenCalledTimes(1);
    expect(mocks.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('keeps the draft when the registration backend rejects an incorrect code', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      await result.current.startCustomerRegistration({
        fullName: 'Asha Patel',
        email: 'asha@example.com',
        phone: '9876543210',
        password: PASSWORD,
        notificationPref: 'email',
      });
    });

    mocks.functions.invoke.mockResolvedValueOnce({
      data: null,
      error: { message: 'Incorrect code. Please check and try again.', code: 'invalid_otp' },
    });
    await act(async () => {
      expect(
        await result.current.completeCustomerRegistration({
          email: 'asha@example.com',
          token: '123456',
        }),
      ).toEqual({ error: 'Incorrect code. Please check and try again.' });
    });
    expect(mocks.auth.signInWithPassword).not.toHaveBeenCalled();
    expect(result.current.pendingRegistrationEmail).toBe('asha@example.com');
  });

  it('duplicate check calls the boolean-only RPC with normalised values', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: false, error: null });
    const { result } = await renderAuth();
    await act(async () => {
      expect(await result.current.accountIdentityExists({ email: ' ASHA@Example.com ', phone: '9876543210' })).toEqual({
        exists: false,
        error: null,
      });
    });
    expect(mocks.rpc).toHaveBeenCalledWith('auth_identity_exists', {
      p_email: 'asha@example.com',
      p_phone: '+919876543210',
    });
  });

  it('does not block account creation when the identity RPC is unavailable', async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'Could not find the function public.auth_identity_exists(p_email, p_phone) in the schema cache', code: 'PGRST202' },
    });

    const { result } = await renderAuth();
    await act(async () => {
      expect(await result.current.accountIdentityExists({ email: 'ASHA@Example.com', phone: '9876543210' })).toEqual({
        exists: null,
        error: null,
      });
    });

    expect(mocks.functions.invoke).not.toHaveBeenCalled();
  });

  it('password sign-in never performs an identity lookup', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      await result.current.signInWithPassword('asha@example.com', PASSWORD);
    });
    expect(mocks.rpc).toHaveBeenCalledWith('log_user_activity', expect.objectContaining({
      p_event_type: 'login',
      p_user_id: 'user-1',
    }));
    expect(mocks.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'asha@example.com',
      password: PASSWORD,
    });
  });

  it('password errors stay generic for invalid credentials', async () => {
    mocks.auth.signInWithPassword.mockResolvedValueOnce({ error: { message: 'Invalid login credentials' } });
    const { result } = await renderAuth();
    await act(async () => {
      const res = await result.current.signInWithPassword('asha@example.com', 'wrong');
      expect(res.error).toBe('Incorrect email or password.');
    });
  });

  it('maps login, recovery and phone OTP verification to the correct Supabase type', async () => {
    const { result } = await renderAuth();

    await act(async () => {
      await result.current.verifyOtp({ method: 'email', identifier: 'asha@example.com', token: '123456', flow: 'login' });
    });
    expect(mocks.auth.verifyOtp).toHaveBeenLastCalledWith({
      email: 'asha@example.com', token: '123456', type: 'email',
    });

    await act(async () => {
      await result.current.verifyOtp({ method: 'email', identifier: 'asha@example.com', token: '123456', flow: 'recovery' });
    });
    expect(mocks.auth.verifyOtp).toHaveBeenLastCalledWith({
      email: 'asha@example.com', token: '123456', type: 'recovery',
    });

    await act(async () => {
      await result.current.verifyOtp({ method: 'phone', identifier: '9876543210', token: '123456' });
    });
    expect(mocks.auth.verifyOtp).toHaveBeenLastCalledWith({
      phone: '+919876543210', token: '123456', type: 'sms',
    });
  });

  it('rejects malformed OTPs locally with no Supabase call', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      expect(await result.current.verifyOtp({ method: 'email', identifier: 'a@example.com', token: '123' })).toEqual({
        error: 'Enter the 6-digit code',
      });
    });
    await act(async () => {
      expect(await result.current.verifyOtp({ method: 'email', identifier: 'a@example.com', token: '123456789' })).toEqual({
        error: 'Enter the 6-digit code',
      });
    });
    expect(mocks.auth.verifyOtp).not.toHaveBeenCalled();
  });

  it('maps expired and rate-limited OTP errors correctly', async () => {
    mocks.auth.verifyOtp.mockResolvedValueOnce({
      error: { message: 'Token has expired or is invalid', code: 'otp_expired' },
    });
    const { result } = await renderAuth();
    await act(async () => {
      const res = await result.current.verifyOtp({ method: 'email', identifier: 'asha@example.com', token: '123456' });
      expect(res.error).toBe('That code has expired. Request a new one.');
    });
  });

  it('customer forgot-password sends recovery OTPs without revealing whether the email exists', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      expect(await result.current.sendCustomerRecoveryOtp('ASHA@Example.com')).toEqual({ error: null });
    });
    expect(mocks.auth.resetPasswordForEmail).toHaveBeenCalledWith('asha@example.com', {
      redirectTo: `${ORIGIN}/verify-otp`,
    });

    await act(async () => {
      expect(await result.current.sendCustomerRecoveryOtp('nobody@example.com')).toEqual({ error: null });
    });
    expect(mocks.auth.resetPasswordForEmail).toHaveBeenCalledTimes(2);
    expect(mocks.auth.resetPasswordForEmail).toHaveBeenLastCalledWith('nobody@example.com', {
      redirectTo: `${ORIGIN}/verify-otp`,
    });
  });

  it('registration resend requests a fresh OTP from memory without the password', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      await result.current.startCustomerRegistration({
        fullName: 'Asha Patel',
        email: 'asha@example.com',
        phone: '9876543210',
        password: PASSWORD,
        notificationPref: 'email',
      });
    });

    await act(async () => {
      expect(
        await result.current.resendOtp({
          method: 'email',
          identifier: 'ASHA@Example.com',
          flow: 'registration',
        }),
      ).toEqual({ error: null });
    });

    expect(mocks.functions.invoke).toHaveBeenNthCalledWith(2, 'customer-registration', {
      body: {
        action: 'request',
        fullName: 'Asha Patel',
        email: 'asha@example.com',
        phone: '+919876543210',
        notificationPref: 'email',
      },
    });
    expect(JSON.stringify(mocks.functions.invoke.mock.calls[1]?.[1])).not.toContain(PASSWORD);
    expect(mocks.auth.resend).not.toHaveBeenCalled();
  });

  it('recovery resend uses the recovery API', async () => {
    const { result } = await renderAuth();

    await act(async () => {
      await result.current.resendOtp({ method: 'email', identifier: 'asha@example.com', flow: 'recovery' });
    });
    expect(mocks.auth.resetPasswordForEmail).toHaveBeenCalledWith('asha@example.com', {
      redirectTo: `${ORIGIN}/verify-otp`,
    });
  });

  it('resend reissues updateUser for email linking and email_change for the old address', async () => {
    const { result } = await renderAuth();

    await act(async () => {
      await result.current.resendOtp({ method: 'email', identifier: 'new@example.com', flow: 'linking' });
    });
    expect(mocks.auth.updateUser).toHaveBeenCalledWith({ email: 'new@example.com' });

    await act(async () => {
      await result.current.resendOtp({
        method: 'email',
        identifier: 'old@example.com',
        flow: 'linking',
        emailChangeStep: 'current',
      });
    });
    expect(mocks.auth.resend).toHaveBeenCalledWith({
      type: 'email_change',
      email: 'old@example.com',
      options: { emailRedirectTo: `${ORIGIN}/verify-otp` },
    });
  });

  it('linked verification uses email_change and reports secure-change second step', async () => {
    mocks.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'old@example.com', new_email: 'new@example.com' } },
      error: null,
    });
    const { result } = await renderAuth();

    await act(async () => {
      const res = await result.current.verifyLinkedOtp({
        method: 'email',
        identifier: 'new@example.com',
        token: '123456',
      });
      expect(res).toEqual({
        error: null,
        needsSecondConfirmation: true,
        currentEmail: 'old@example.com',
      });
    });
    expect(mocks.auth.verifyOtp).toHaveBeenCalledWith({
      email: 'new@example.com', token: '123456', type: 'email_change',
    });
  });

  it('setPassword checks the live session instead of stale context user', async () => {
    mocks.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    const { result } = await renderAuth();
    await act(async () => {
      const res = await result.current.setPassword(PASSWORD);
      expect(res.error).toBe('Sign in before setting a password.');
    });
    expect(mocks.auth.updateUser).not.toHaveBeenCalled();

    await act(async () => {
      const res = await result.current.setPassword('short');
      expect(res.error).toContain('between 8 and 72 characters');
    });
    expect(mocks.auth.updateUser).not.toHaveBeenCalled();

    await act(async () => {
      expect(await result.current.setPassword(PASSWORD)).toEqual({ error: null });
    });
    expect(mocks.auth.updateUser).toHaveBeenCalledWith({ password: PASSWORD });
  });

  it('maps weak password errors by code without leaking details', async () => {
    mocks.auth.updateUser.mockResolvedValueOnce({ error: { message: 'Password too weak', code: 'weak_password' } });
    const { result } = await renderAuth();
    await act(async () => {
      const res = await result.current.setPassword(PASSWORD);
      expect(res.error).toBe('Choose a stronger password with at least 8 characters.');
    });
  });
});
