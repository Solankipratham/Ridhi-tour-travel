/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { normaliseIndianMobile } from '@/lib/utils';
import { recordUserActivity } from '@/lib/activity';
import { NO_ACCOUNT_EMAIL_MESSAGE, NO_ACCOUNT_PHONE_MESSAGE, PHONE_COMING_SOON_MESSAGE } from '@/lib/authMessages';
import type { NotificationPref, Profile, UserRole } from '@/types';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72;

export const OTP_MIN_LENGTH = 6;
export const OTP_MAX_LENGTH = 6;
export const OTP_EXPIRY_MINUTES = 5;
const OTP_RE = /^\d{6}$/;
export const RESEND_COOLDOWN_SECONDS = 60;

export type AuthMethod = 'phone' | 'email';
export type OtpFlow = 'registration' | 'login' | 'recovery' | 'linking';
export type EmailChangeStep = 'new' | 'current';

interface AuthLikeError {
  message?: string | null;
  code?: string | null;
  status?: number;
}
interface VerifyResult {
  error: string | null;
  needsSecondConfirmation?: boolean;
  currentEmail?: string;
}

function errorMessage(error: AuthLikeError | null | undefined): string {
  return String(error?.message ?? '').toLowerCase();
}
function isRateLimit(error: unknown): boolean {
  const msg = String((error as { message?: string })?.message ?? error ?? '').toLowerCase();
  return msg.includes('rate') || msg.includes('too many');
}

export interface RegistrationInput {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  notificationPref: NotificationPref;
}

interface RegistrationOtpResponse {
  code?: string;
  error?: string;
  retryAfter?: number;
  expiresAt?: string;
  serverNow?: string;
  resendAfter?: number;
}

function registrationOtpResponse(payload: unknown): RegistrationOtpResponse {
  if (!payload || typeof payload !== 'object') return {};
  const record = payload as Record<string, unknown>;
  return {
    ...(typeof record.code === 'string' ? { code: record.code } : {}),
    ...(typeof record.error === 'string' ? { error: record.error } : {}),
    ...(typeof record.retryAfter === 'number' ? { retryAfter: record.retryAfter } : {}),
    ...(typeof record.expiresAt === 'string' ? { expiresAt: record.expiresAt } : {}),
    ...(typeof record.serverNow === 'string' ? { serverNow: record.serverNow } : {}),
    ...(typeof record.resendAfter === 'number' ? { resendAfter: record.resendAfter } : {}),
  };
}

async function readRegistrationOtpResponse(data: unknown, error: unknown): Promise<RegistrationOtpResponse> {
  if (data !== null && data !== undefined) return registrationOtpResponse(data);
  const context = (error as { context?: { json?: () => Promise<unknown> } } | null)?.context;
  if (typeof context?.json !== 'function') return {};
  try {
    return registrationOtpResponse(await context.json());
  } catch {
    return {};
  }
}

function registrationOtpTiming(payload: RegistrationOtpResponse) {
  const expiresAt = typeof payload.expiresAt === 'string'
    && Number.isFinite(Date.parse(payload.expiresAt))
    ? payload.expiresAt
    : undefined;
  const serverNow = typeof payload.serverNow === 'string'
    && Number.isFinite(Date.parse(payload.serverNow))
    ? payload.serverNow
    : undefined;
  const resendAfterSeconds = Number(payload.resendAfter);
  return {
    ...(expiresAt ? { expiresAt } : {}),
    ...(serverNow ? { serverNow } : {}),
    ...(Number.isFinite(resendAfterSeconds) && resendAfterSeconds >= 0 ? { resendAfterSeconds } : {}),
  };
}

export interface AuthState {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: UserRole;
  loading: boolean;
  profileLoading: boolean;
}

export interface AuthContextValue extends AuthState {
  signInWithPhone: (phone: string) => Promise<{ error: string | null }>;
  signInWithEmail: (email: string) => Promise<{ error: string | null }>;
  startCustomerRegistration: (input: RegistrationInput) => Promise<{
    error: string | null;
    rateLimited?: boolean;
    retryAfterSeconds?: number;
    expiresAt?: string;
    serverNow?: string;
    resendAfterSeconds?: number;
  }>;
  resendCustomerRegistrationOtp: (email: string) => Promise<{
    error: string | null;
    rateLimited?: boolean;
    retryAfterSeconds?: number;
    expiresAt?: string;
    serverNow?: string;
    resendAfterSeconds?: number;
  }>;
  completeCustomerRegistration: (params: { email: string; token: string }) => Promise<{ error: string | null; userId?: string }>;
  pendingRegistrationEmail: string | null;
  cancelCustomerRegistration: () => void;
  accountIdentityExists: (params: { email?: string; phone?: string }) => Promise<{ exists: boolean | null; error: string | null }>;
  signInWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  setPassword: (password: string) => Promise<{ error: string | null }>;
  reauthenticate: () => Promise<{ error: string | null }>;
  verifyReauthOtp: (token: string) => Promise<{ error: string | null }>;
  sendPasswordReset: (email: string) => Promise<{ error: string | null }>;
  sendCustomerRecoveryOtp: (email: string) => Promise<{ error: string | null }>;
  verifyOtp: (params: {
    method: AuthMethod;
    identifier: string;
    token: string;
    flow?: Extract<OtpFlow, 'login' | 'recovery'>;
  }) => Promise<{ error: string | null }>;
  resendOtp: (params: {
    method: AuthMethod;
    identifier: string;
    flow?: OtpFlow;
    emailChangeStep?: EmailChangeStep;
  }) => Promise<{ error: string | null; rateLimited?: boolean; retryAfterSeconds?: number }>;
  linkEmail: (email: string) => Promise<{ error: string | null }>;
  linkPhone: (phone: string) => Promise<{ error: string | null }>;
  verifyLinkedOtp: (params: { method: AuthMethod; identifier: string; token: string }) => Promise<VerifyResult>;
  updateProfile: (patch: Partial<Pick<Profile, 'full_name' | 'notification_pref' | 'avatar_url'>>) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function useSupabaseProfileState() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<UserRole>('customer');
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadProfile = useCallback(async (userId: string) => {
    setProfileLoading(true);
    try {
      const [{ data: prof }, { data: roleRow }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
        supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', userId)
          .order('role', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      setProfile((prof as Profile | null) ?? null);
      setRole((roleRow?.role as UserRole | undefined) ?? 'customer');
    } catch (err) {
      console.error('[auth] profile load failed', err);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session?.user) void loadProfile(data.session.user.id);
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setUser(next?.user ?? null);
      if (next?.user) void loadProfile(next.user.id);
      else {
        setProfile(null);
        setRole('customer');
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  return { session, setSession, user, setUser, profile, setProfile, role, setRole, loading, setLoading, profileLoading, loadProfile };
}

function useCommonAuthActions(
  user: User | null,
  loadProfile: (userId: string) => Promise<void>,
) {
  const signInWithPhone = useCallback(async (phone: string) => {
    const e164 = normaliseIndianMobile(phone);
    if (!e164) return { error: 'Enter a valid 10-digit Indian mobile number.' };
    const { error } = await supabase.auth.signInWithOtp({
      phone: e164,
      options: { shouldCreateUser: false },
    });
    if (error) {
      const msg = errorMessage(error);
      if (isRateLimit(error)) return { error: 'Too many attempts. Please wait a minute before retrying.' };
      if (msg.includes('user not found') || msg.includes('signups not allowed') || msg.includes('signup is disabled')) {
        return { error: NO_ACCOUNT_PHONE_MESSAGE };
      }
      return { error: 'Could not send the verification code. Please try again.' };
    }
    return { error: null };
  }, []);

  const signInWithEmail = useCallback(async (email: string) => {
    const cleanEmail = email.toLowerCase().trim();
    if (!EMAIL_RE.test(cleanEmail)) return { error: 'Enter a valid email address' };
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: { shouldCreateUser: false, emailRedirectTo: typeof window === 'undefined' ? undefined : `${window.location.origin}/verify-otp` },
    });
    if (error) {
      const msg = errorMessage(error);
      if (isRateLimit(error)) return { error: 'Too many attempts. Please wait a minute before retrying.' };
      if (msg.includes('user not found') || msg.includes('signups not allowed') || msg.includes('signup is disabled')) {
        return { error: NO_ACCOUNT_EMAIL_MESSAGE };
      }
      return { error: 'Could not send the verification email. Please try again.' };
    }
    return { error: null };
  }, []);

  const [pendingRegistrationEmail, setPendingRegistrationEmail] = useState<string | null>(null);
  const pendingRegistrationRef = useRef<RegistrationInput | null>(null);

  const startCustomerRegistration = useCallback(async (input: RegistrationInput) => {
    const fullName = input.fullName.trim();
    const email = input.email.toLowerCase().trim();
    const phone = normaliseIndianMobile(input.phone);
    if (fullName.length < 2) return { error: 'Please enter your full name.' };
    if (!EMAIL_RE.test(email)) return { error: 'Enter a valid email address.' };
    if (!phone) return { error: 'Enter a valid 10-digit Indian mobile number.' };
    if (input.password.length < PASSWORD_MIN || input.password.length > PASSWORD_MAX) {
      return { error: `Password must be between ${PASSWORD_MIN} and ${PASSWORD_MAX} characters.` };
    }

    const { data, error } = await supabase.functions.invoke('customer-registration', {
      body: {
        action: 'request',
        fullName,
        email,
        phone,
        notificationPref: input.notificationPref,
      },
    });
    const payload = await readRegistrationOtpResponse(data, error);
    const errCode = payload.code ?? (error as { code?: string } | null)?.code;
    const retryAfterSeconds = Number(payload.retryAfter ?? 0) || undefined;
    const timing = registrationOtpTiming(payload);
    if (error || payload.error) {
      const msg = String(payload.error ?? (error as { message?: string } | null)?.message ?? '');
      if (errCode === 'resend_cooldown') {
        pendingRegistrationRef.current = { ...input, fullName, email, phone };
        setPendingRegistrationEmail(email);
        return { error: null, rateLimited: true, retryAfterSeconds, ...timing };
      }
      if (isRateLimit(msg)) return { error: 'Too many requests. Please wait before trying again.', rateLimited: true, retryAfterSeconds };
      return { error: msg || 'Could not send the verification code. Please try again.' };
    }

    pendingRegistrationRef.current = { ...input, fullName, email, phone };
    setPendingRegistrationEmail(email);
    return { error: null, rateLimited: Boolean(errCode === 'resend_cooldown'), retryAfterSeconds, ...timing };
  }, []);

  const resendCustomerRegistrationOtp = useCallback(async (email: string) => {
    const cleanEmail = email.toLowerCase().trim();
    const draft = pendingRegistrationRef.current;
    if (!draft || draft.email !== cleanEmail) {
      return { error: 'Your registration details are no longer available. Please register again.' };
    }
    const { data, error } = await supabase.functions.invoke('customer-registration', {
      body: {
        action: 'request',
        fullName: draft.fullName,
        email: draft.email,
        phone: draft.phone,
        notificationPref: draft.notificationPref,
      },
    });
    const payload = await readRegistrationOtpResponse(data, error);
    const errCode = payload.code ?? (error as { code?: string } | null)?.code;
    const retryAfterSeconds = Number(payload.retryAfter ?? 0) || undefined;
    const timing = registrationOtpTiming(payload);
    if (error || payload.error) {
      const msg = String(payload.error ?? (error as { message?: string } | null)?.message ?? '');
      if (errCode === 'resend_cooldown') return { error: null, rateLimited: true, retryAfterSeconds, ...timing };
      return { error: msg || 'Could not resend the code. Please try again.', rateLimited: isRateLimit(msg), retryAfterSeconds, ...timing };
    }
    return { error: null, ...timing };
  }, []);

  const completeCustomerRegistration = useCallback(async ({ email, token }: { email: string; token: string }) => {
    const cleanEmail = email.toLowerCase().trim();
    if (!OTP_RE.test(token)) return { error: `Enter the ${OTP_MIN_LENGTH}-digit code` };
    const draft = pendingRegistrationRef.current;
    if (!draft || draft.email !== cleanEmail) {
      return { error: 'Your registration details are no longer available. Please register again.' };
    }

    const { data, error } = await supabase.functions.invoke('customer-registration', {
      body: {
        action: 'verify',
        email: cleanEmail,
        token,
        password: draft.password,
      },
    });
    const payload = (data ?? {}) as { error?: string; userId?: string; code?: string };
    if (error || payload.error) {
      const msg = String(payload.error ?? (error as { message?: string } | null)?.message ?? 'Verification failed. Please try again.');
      return { error: msg };
    }

    const signIn = await supabase.auth.signInWithPassword({ email: cleanEmail, password: draft.password });
    if (signIn.error) {
      return { error: 'Account created, but sign-in failed. Please sign in manually.' };
    }
    // Save profile preferences/name (best-effort; profile row exists/triggered server-side).
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id ?? payload.userId;
    if (userId) {
      await supabase.from('profiles').update({
        full_name: draft.fullName,
        notification_pref: draft.notificationPref,
      }).eq('id', userId);
    }
    pendingRegistrationRef.current = null;
    setPendingRegistrationEmail(null);
    return { error: null, userId };
  }, []);

  const cancelCustomerRegistration = useCallback(() => {
    pendingRegistrationRef.current = null;
    setPendingRegistrationEmail(null);
  }, []);
  const accountIdentityExists = useCallback(async ({ email, phone }: { email?: string; phone?: string }) => {
    const cleanEmail = email?.trim().toLowerCase() || null;
    const e164 = phone ? normaliseIndianMobile(phone) : null;
    if (!cleanEmail && !e164) return { exists: null, error: 'Enter an email address or mobile number.' };
    const { data, error } = await supabase.rpc('auth_identity_exists', { p_email: cleanEmail, p_phone: e164 });
    if (!error) return { exists: Boolean(data), error: null };
    return { exists: null, error: null };
  }, []);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    // Admin password login still uses Supabase Auth (admin accounts are Supabase-managed).
    // Also used as a fallback for legacy customers if needed.
    const cleanEmail = email.toLowerCase().trim();
    if (!EMAIL_RE.test(cleanEmail)) return { error: 'Enter a valid email address' };
    if (!password) return { error: 'Enter your password' };

    const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
    if (error) {
      const msg = errorMessage(error);
      if (msg.includes('invalid login credentials')) return { error: 'Incorrect email or password.' };
      if (isRateLimit(error)) return { error: 'Too many attempts. Please wait a minute before retrying.' };
      return { error: 'Sign in failed. Please try again.' };
    }
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      void recordUserActivity({ userId: data.user.id, eventType: 'login', title: 'Signed in', description: 'Signed in with email and password.' });
    }
    return { error: null };
  }, []);

  const setPassword = useCallback(async (password: string) => {
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
      return { error: `Password must be between ${PASSWORD_MIN} and ${PASSWORD_MAX} characters.` };
    }
    const { data, error: lookupError } = await supabase.auth.getUser();
    if (lookupError || !data.user) return { error: 'Sign in before setting a password.' };
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      const code = String((error as { code?: string } | null)?.code ?? '').toLowerCase();
      const msg = errorMessage(error);
      if (code.includes('weak') || msg.includes('weak')) {
        return { error: 'Choose a stronger password with at least 8 characters.' };
      }
      return { error: 'Could not save your password. Please try again.' };
    }
    return { error: null };
  }, []);

  const reauthenticate = useCallback(async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return { error: 'Sign in before verifying your identity.' };
    const { error } = await supabase.auth.reauthenticate();
    if (error) return { error: isRateLimit(error) ? 'Too many attempts. Please wait a minute before retrying.' : 'Could not send the verification code. Please try again.' };
    return { error: null };
  }, []);

  const verifyReauthOtp = useCallback(async (token: string) => {
    if (!OTP_RE.test(token)) return { error: `Enter the ${OTP_MIN_LENGTH}-digit code` };
    const { data } = await supabase.auth.getUser();
    const email = data.user?.email;
    if (!email) return { error: 'Sign in before verifying your identity.' };
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'reauthentication' });
    if (error) return { error: 'Verification failed. Please try again.' };
    return { error: null };
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const cleanEmail = email.toLowerCase().trim();
    if (!EMAIL_RE.test(cleanEmail)) return { error: 'Enter a valid email address' };
    // Admin reset uses Supabase Auth reset email (admin portal flow).
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: typeof window === 'undefined' ? undefined : `${window.location.origin}/admin/reset-password`,
    });
    if (error) return { error: isRateLimit(error) ? 'Too many requests. Please wait before trying again.' : 'Could not send the reset link. Please try again.' };
    return { error: null };
  }, []);

  const sendCustomerRecoveryOtp = useCallback(async (email: string) => {
    const cleanEmail = email.toLowerCase().trim();
    if (!EMAIL_RE.test(cleanEmail)) return { error: 'Enter a valid email address' };
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: typeof window === 'undefined' ? undefined : `${window.location.origin}/verify-otp`,
    });
    if (resetError) return { error: 'Could not send a recovery code. Please try again.' };
    return { error: null };
  }, []);

  const verifyOtp = useCallback(async ({ method, identifier, token, flow = 'login' }: { method: AuthMethod; identifier: string; token: string; flow?: Extract<OtpFlow, 'login' | 'recovery'>; }) => {
    if (!OTP_RE.test(token)) return { error: `Enter the ${OTP_MIN_LENGTH}-digit code` };
    const otpType = method === 'phone' ? 'sms' : flow === 'recovery' ? 'recovery' : 'email';
    const { error } = method === 'phone'
      ? await supabase.auth.verifyOtp({ phone: normaliseIndianMobile(identifier) ?? identifier, token, type: 'sms' })
      : await supabase.auth.verifyOtp({ email: identifier.toLowerCase().trim(), token, type: otpType });
    if (error) {
      const msg = errorMessage(error);
      if (msg.includes('expired')) return { error: 'That code has expired. Request a new one.' };
      if (isRateLimit(error)) return { error: 'Too many attempts. Please wait a minute before retrying.' };
      return { error: 'Verification failed. Please try again.' };
    }
    return { error: null };
  }, []);

  const resendOtp = useCallback(async ({ method, identifier, flow = 'login', emailChangeStep = 'new' }: { method: AuthMethod; identifier: string; flow?: OtpFlow; emailChangeStep?: EmailChangeStep; }) => {
    const cleanIdentifier = method === 'phone'
      ? (normaliseIndianMobile(identifier) ?? identifier)
      : identifier.toLowerCase().trim();
    if (flow === 'registration') {
      return resendCustomerRegistrationOtp(cleanIdentifier);
    }
    if (flow === 'recovery') {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanIdentifier, {
        redirectTo: typeof window === 'undefined' ? undefined : `${window.location.origin}/verify-otp`,
      });
      if (error) return { error: 'Could not resend the code. Please try again.' };
      return { error: null };
    }
    if (flow === 'linking') {
      if (emailChangeStep === 'current') {
        const { error } = await supabase.auth.resend({
          type: 'email_change',
          email: cleanIdentifier,
          options: { emailRedirectTo: typeof window === 'undefined' ? undefined : `${window.location.origin}/verify-otp` },
        });
        if (error) return { error: 'Could not resend the code. Please try again.' };
        return { error: null };
      }
      const { error } = await supabase.auth.updateUser({ email: cleanIdentifier });
      if (error) return { error: 'Could not resend the code. Please try again.' };
      return { error: null };
    }
    const { error } = await supabase.auth.signInWithOtp({
      ...(method === 'phone' ? { phone: cleanIdentifier } : { email: cleanIdentifier }),
      options: { shouldCreateUser: false },
    });
    if (error) return { error: 'Could not resend the code. Please try again.' };
    return { error: null };
  }, [resendCustomerRegistrationOtp]);

  const linkEmail = useCallback(async (email: string) => {
    const cleanEmail = email.toLowerCase().trim();
    if (!EMAIL_RE.test(cleanEmail)) return { error: 'Enter a valid email address' };
    const { error } = await supabase.auth.updateUser({ email: cleanEmail });
    if (error) return { error: 'Could not send the verification code. Please try again.' };
    return { error: null };
  }, []);

  const linkPhone = useCallback(async (_phone: string) => {
    return { error: PHONE_COMING_SOON_MESSAGE };
  }, []);

  const verifyLinkedOtp = useCallback(async ({ method, identifier, token }: { method: AuthMethod; identifier: string; token: string }): Promise<VerifyResult> => {
    if (method !== 'email') return { error: PHONE_COMING_SOON_MESSAGE };
    if (!OTP_RE.test(token)) return { error: `Enter the ${OTP_MIN_LENGTH}-digit code` };
    const cleanEmail = identifier.toLowerCase().trim();
    const { error } = await supabase.auth.verifyOtp({ email: cleanEmail, token, type: 'email_change' });
    if (error) {
      const msg = errorMessage(error);
      if (msg.includes('expired')) return { error: 'That code has expired. Request a new one.' };
      return { error: 'Verification failed. Please try again.' };
    }
    const { data: userData } = await supabase.auth.getUser();
    const currentEmail = userData.user?.email ?? null;
    // A second code is sent to the existing address by Supabase before the
    // change is finalised. The UI/VerifyOtp screen handles that second step.
    return {
      error: null,
      needsSecondConfirmation: Boolean(currentEmail && currentEmail !== cleanEmail),
      currentEmail: currentEmail ?? undefined,
    };
  }, []);

  const updateProfile = useCallback(async (patch: Partial<Pick<Profile, 'full_name' | 'notification_pref' | 'avatar_url'>>) => {
    if (!user) return { error: 'Not signed in' };
    const { error } = await supabase
      .from('profiles')
      .update({
        ...(patch.full_name !== undefined ? { full_name: patch.full_name.trim() } : {}),
        ...(patch.notification_pref !== undefined ? { notification_pref: patch.notification_pref } : {}),
        ...(patch.avatar_url !== undefined ? { avatar_url: patch.avatar_url } : {}),
      })
      .eq('id', user.id);
    if (error) return { error: 'Could not save changes. Please try again.' };
    void recordUserActivity({ userId: user.id, eventType: 'profile_updated', title: 'Profile updated', description: 'Account profile details were changed.' });
    await loadProfile(user.id);
    return { error: null };
  }, [user, loadProfile]);

  const signOut = useCallback(async () => {
    const userId = user?.id ?? (await supabase.auth.getUser()).data.user?.id;
    if (userId) {
      void recordUserActivity({ userId, eventType: 'logout', title: 'Signed out', description: 'Signed out of the account.' });
    }
    try { await supabase.auth.signOut(); } catch { /* ignore */ }
  }, [user]);

  return {
    signInWithPhone,
    signInWithEmail,
    startCustomerRegistration,
    resendCustomerRegistrationOtp,
    completeCustomerRegistration,
    cancelCustomerRegistration,
    accountIdentityExists,
    signInWithPassword,
    setPassword,
    reauthenticate,
    verifyReauthOtp,
    sendPasswordReset,
    sendCustomerRecoveryOtp,
    verifyOtp,
    resendOtp,
    linkEmail,
    linkPhone,
    verifyLinkedOtp,
    updateProfile,
    signOut,
    pendingRegistrationEmail,
  };
}

function SupabaseAuthProvider({ children }: { children: ReactNode }) {
  const {
    session, user, profile, setProfile, role, setRole, loading, setLoading: _setLoading, profileLoading, loadProfile,
  } = useSupabaseProfileState();
  void _setLoading;

  const actions = useCommonAuthActions(user, loadProfile);

  const signOut = useCallback(async () => {
    await actions.signOut();
    setProfile(null);
    setRole('customer');
  }, [actions, setProfile, setRole]);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    session,
    profile,
    role,
    loading,
    profileLoading,
    ...actions,
    signOut,
    refreshProfile: async () => { if (user) await loadProfile(user.id); },
  }), [user, session, profile, role, loading, profileLoading, actions, signOut, loadProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  return <SupabaseAuthProvider>{children}</SupabaseAuthProvider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}


export function usableChannels(profile: Profile | null): Array<'sms' | 'email'> {
  if (!profile) return [];
  const pref: NotificationPref = profile.notification_pref;
  const channels: Array<'sms' | 'email'> = pref === 'both' ? ['sms', 'email'] : pref === 'sms' ? ['sms'] : ['email'];
  return channels.filter((c) => (c === 'sms' ? profile.phone_verified : profile.email_verified));
}
