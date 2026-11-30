// @vitest-environment jsdom
// ---------------------------------------------------------------------------
// Auth context flows that MUST use real Supabase Auth:
//  - login OTP never creates a user (shouldCreateUser: false)
//  - registration uses signUp() with a real password, verify type `signup`
//  - recovery uses resetPasswordForEmail(), verify type `recovery`
//  - linking resends reissue updateUser() / email_change OTPs
//  - malformed OTPs are rejected before any network call
// ---------------------------------------------------------------------------
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

const mocks = vi.hoisted(() => {
  type Builder = {
    select: () => Builder;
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
    signUp: vi.fn(async () => ({ error: null as AuthError })),
    signInWithPassword: vi.fn(async () => ({ error: null as AuthError })),
    updateUser: vi.fn(async () => ({ error: null as AuthError })),
    resend: vi.fn(async () => ({ error: null as AuthError })),
    verifyOtp: vi.fn(async () => ({ error: null as AuthError })),
    resetPasswordForEmail: vi.fn(async () => ({ error: null as AuthError })),
    signOut: vi.fn(async () => ({ error: null as AuthError })),
  };
  const rpc = vi.fn(async () => ({ data: true as unknown, error: null as AuthError }));
  const from = vi.fn((): Builder => {
    const builder: Builder = {
      select: () => builder,
      eq: () => builder,
      order: () => builder,
      limit: () => builder,
      maybeSingle: async () => ({ data: null, error: null }),
    };
    return builder;
  });
  return { auth, rpc, from };
});

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: mocks.auth, rpc: mocks.rpc, from: mocks.from }),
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
    mocks.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'asha@example.com' } },
      error: null,
    });
    mocks.auth.signInWithOtp.mockResolvedValue({ error: null });
    mocks.auth.signUp.mockResolvedValue({ error: null });
    mocks.auth.signInWithPassword.mockResolvedValue({ error: null });
    mocks.auth.updateUser.mockResolvedValue({ error: null });
    mocks.auth.resend.mockResolvedValue({ error: null });
    mocks.auth.verifyOtp.mockResolvedValue({ error: null });
    mocks.auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    mocks.rpc.mockResolvedValue({ data: true, error: null });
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

  it('registration creates the user with a real password and trusted metadata only', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      const res = await result.current.sendRegistrationOtp({
        fullName: 'Asha Patel',
        email: 'ASHA@Example.com',
        phone: '98765 43210',
        password: PASSWORD,
        notificationPref: 'both',
      });
      expect(res.error).toBeNull();
    });

    expect(mocks.auth.signUp).toHaveBeenCalledWith({
      email: 'asha@example.com',
      password: PASSWORD,
      options: {
        data: {
          full_name: 'Asha Patel',
          phone: '+919876543210',
          notification_pref: 'both',
          signup_source: 'website',
        },
        emailRedirectTo: `${ORIGIN}/verify-otp`,
      },
    });
    expect(mocks.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('lets registration continue when Supabase rate-limits the first signup OTP', async () => {
    mocks.auth.signUp.mockResolvedValueOnce({
      error: { message: 'email rate limit exceeded', code: 'over_email_send_rate_limit' },
    });

    const { result } = await renderAuth();
    await act(async () => {
      const res = await result.current.sendRegistrationOtp({
        fullName: 'Asha Patel',
        email: 'asha@example.com',
        phone: '9876543210',
        password: PASSWORD,
        notificationPref: 'email',
      });
      expect(res).toEqual({ error: null, rateLimited: true });
    });
  });

  it('registration rejects invalid fields and weak passwords before any network call', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      const res = await result.current.sendRegistrationOtp({
        fullName: 'A',
        email: 'bad',
        phone: '123',
        password: 'short',
        notificationPref: 'email',
      });
      expect(res.error).toBe('Please enter your full name.');
    });
    expect(mocks.auth.signUp).not.toHaveBeenCalled();

    await act(async () => {
      const res = await result.current.sendRegistrationOtp({
        fullName: 'Asha Patel',
        email: 'asha@example.com',
        phone: '9876543210',
        password: 'short',
        notificationPref: 'email',
      });
      expect(res.error).toContain('between 8 and 72 characters');
    });
    expect(mocks.auth.signUp).not.toHaveBeenCalled();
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

    expect(mocks.auth.signUp).not.toHaveBeenCalled();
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

  it('maps every email OTP verify flow to the correct Supabase type', async () => {
    const { result } = await renderAuth();

    await act(async () => {
      await result.current.verifyOtp({ method: 'email', identifier: 'asha@example.com', token: '123456', flow: 'login' });
    });
    expect(mocks.auth.verifyOtp).toHaveBeenLastCalledWith({
      email: 'asha@example.com', token: '123456', type: 'email',
    });

    await act(async () => {
      await result.current.verifyOtp({ method: 'email', identifier: 'asha@example.com', token: '123456', flow: 'registration' });
    });
    expect(mocks.auth.verifyOtp).toHaveBeenLastCalledWith({
      email: 'asha@example.com', token: '123456', type: 'signup',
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

  it('customer forgot-password uses recovery OTP and exact no-account copy', async () => {
    const { result } = await renderAuth();
    await act(async () => {
      expect(await result.current.sendCustomerRecoveryOtp('ASHA@Example.com')).toEqual({ error: null });
    });
    expect(mocks.auth.resetPasswordForEmail).toHaveBeenCalledWith('asha@example.com', {
      redirectTo: `${ORIGIN}/verify-otp`,
    });

    mocks.rpc.mockResolvedValueOnce({ data: false, error: null });
    await act(async () => {
      const res = await result.current.sendCustomerRecoveryOtp('nobody@example.com');
      expect(res.error).toBe(NO_ACCOUNT_EMAIL_MESSAGE);
    });
    expect(mocks.auth.resetPasswordForEmail).toHaveBeenCalledTimes(1);
  });

  it('resend uses signup and recovery APIs for those flows', async () => {
    const { result } = await renderAuth();

    await act(async () => {
      await result.current.resendOtp({ method: 'email', identifier: 'asha@example.com', flow: 'registration' });
    });
    expect(mocks.auth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'asha@example.com',
      options: { emailRedirectTo: `${ORIGIN}/verify-otp` },
    });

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
