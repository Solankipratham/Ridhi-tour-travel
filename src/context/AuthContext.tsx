/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { normaliseIndianMobile } from '@/lib/utils';
import { NO_ACCOUNT_EMAIL_MESSAGE, NO_ACCOUNT_PHONE_MESSAGE } from '@/lib/authMessages';
import { recordUserActivity } from '@/lib/activity';
import type { NotificationPref, Profile, UserRole } from '@/types';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72;

/** Supabase Auth is configured for six-digit email/SMS OTPs. */
export const OTP_MIN_LENGTH = 6;
export const OTP_MAX_LENGTH = 6;
const OTP_RE = /^\d{6}$/;

/**
 * Cooldown state for OTP resend (client-side UX; server enforces real limits).
 * Supabase config uses max_frequency = "1m", so 60s avoids guaranteed 429s.
 */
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
  /** Secure email change requires a second code sent to the old address. */
  needsSecondConfirmation?: boolean;
  currentEmail?: string;
}

const RATE_LIMIT_CODES = new Set([
  'over_email_send_rate_limit',
  'over_sms_send_rate_limit',
  'email_rate_limit_exceeded',
  'sms_rate_limit_exceeded',
  'too_many_requests',
  '429',
]);
const MISSING_ACCOUNT_CODES = new Set([
  'email_not_found',
  'user_not_found',
  'signup_not_allowed',
  'user_not_confirmed',
]);
const DUPLICATE_CODES = new Set([
  'email_address_invalid',
  'identity_already_exists',
  'user_already_exists',
  'email_exists',
  'phone_exists',
]);

function errorCode(error: AuthLikeError | null | undefined): string {
  return String(error?.code ?? '').toLowerCase();
}

function errorMessage(error: AuthLikeError | null | undefined): string {
  return String(error?.message ?? '').toLowerCase();
}

function isRateLimit(error: AuthLikeError | null | undefined): boolean {
  return RATE_LIMIT_CODES.has(errorCode(error)) ||
    errorMessage(error).includes('rate limit') ||
    errorMessage(error).includes('too many requests') ||
    errorMessage(error).includes('429');
}

function isMissingAccount(error: AuthLikeError | null | undefined): boolean {
  return MISSING_ACCOUNT_CODES.has(errorCode(error)) ||
    errorMessage(error).includes('user not found') ||
    errorMessage(error).includes('email not found') ||
    errorMessage(error).includes('signups not allowed');
}

function isDuplicate(error: AuthLikeError | null | undefined): boolean {
  return DUPLICATE_CODES.has(errorCode(error)) ||
    errorMessage(error).includes('already registered') ||
    errorMessage(error).includes('already exists') ||
    errorMessage(error).includes('already linked');
}

function isWeakPassword(error: AuthLikeError | null | undefined): boolean {
  return errorCode(error) === 'weak_password' || errorMessage(error).includes('weak password');
}

function isExpiredOtp(error: AuthLikeError | null | undefined): boolean {
  return errorCode(error) === 'otp_expired' ||
    errorMessage(error).includes('expired') ||
    errorMessage(error).includes('invalid or expired');
}

function isInvalidOtp(error: AuthLikeError | null | undefined): boolean {
  return errorMessage(error).includes('invalid') ||
    errorMessage(error).includes('incorrect') ||
    errorMessage(error).includes('not found');
}

function verificationRedirect(path = '/verify-otp'): string | undefined {
  return typeof window === 'undefined' ? undefined : `${window.location.origin}${path}`;
}

/** Redacts contact details and any code-like number before logging errors. */
function redact(value: string): string {
  return value
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/g, '[phone]')
    .replace(/\b\d{6,8}\b/g, '[code]');
}

function debugAuth(flow: string, action: string, details: Record<string, unknown> = {}) {
  if (import.meta.env.DEV) {
    console.debug(`[auth] ${flow}:${action}`, details);
  }
}

function logAuthError(flow: string, action: string, error: AuthLikeError | null | undefined) {
  if (!error) return;
  debugAuth(flow, `${action}:failed`, {
    code: errorCode(error) || null,
    status: error.status ?? null,
    message: redact(String(error.message ?? '')),
  });
}

function mapVerifyError(error: AuthLikeError): string {
  if (isExpiredOtp(error)) return 'That code has expired. Request a new one.';
  if (isInvalidOtp(error)) return 'Incorrect code. Please check and try again.';
  if (isRateLimit(error)) return 'Too many attempts. Please wait before trying again.';
  return 'Verification failed. Please try again.';
}

/**
 * Auth context implementing real Supabase Auth flows:
 *
 *  PHONE LOGIN: signInWithOtp({ phone }) + verifyOtp({ type: 'sms' }).
 *  EMAIL LOGIN: signInWithOtp({ email }) + verifyOtp({ type: 'email' }).
 *  REGISTRATION: signUp({ email, password }) + verifyOtp({ type: 'signup' }).
 *  RECOVERY: resetPasswordForEmail() + verifyOtp({ type: 'recovery' }).
 *  LINKING: updateUser({ phone|email }) + verifyOtp({ phone_change|email_change }).
 *
 * This code never sees, generates or stores an OTP, and the service-role key
 * is never imported into the browser bundle.
 */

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
  /** Login OTP for an EXISTING email account. Never creates a user. */
  signInWithEmail: (email: string) => Promise<{ error: string | null }>;
  /** Registration creates the Auth user with a real password and sends a signup OTP. */
  sendRegistrationOtp: (input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    notificationPref: NotificationPref;
  }) => Promise<{ error: string | null; rateLimited?: boolean }>;
  /** Boolean-only duplicate check; an unavailable RPC is non-blocking. */
  accountIdentityExists: (params: { email?: string; phone?: string }) => Promise<{
    exists: boolean | null;
    error: string | null;
  }>;
  /** Real Supabase email/password sign-in. Used by the Admin Panel and customers. */
  signInWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  /** Sets/updates a password after an authenticated session exists. */
  setPassword: (password: string) => Promise<{ error: string | null }>;
  /**
   * Requests a fresh reauthentication OTP for the SIGNED-IN user (real
   * `supabase.auth.reauthenticate()`). Required before sensitive changes
   * such as changing the password or email when secure changes are on.
   */
  reauthenticate: () => Promise<{ error: string | null }>;
  /** Verifies the reauthentication OTP (type `reauthentication`). */
  verifyReauthOtp: (token: string) => Promise<{ error: string | null }>;
  /** Admin recovery link to /admin/reset-password. */
  sendPasswordReset: (email: string) => Promise<{ error: string | null }>;
  /** Customer forgot-password OTP to /verify-otp (recovery type). */
  sendCustomerRecoveryOtp: (email: string) => Promise<{ error: string | null }>;
  verifyOtp: (params: {
    method: AuthMethod;
    identifier: string;
    token: string;
    flow?: Extract<OtpFlow, 'registration' | 'login' | 'recovery'>;
  }) => Promise<{ error: string | null }>;
  resendOtp: (params: {
    method: AuthMethod;
    identifier: string;
    flow?: OtpFlow;
    emailChangeStep?: EmailChangeStep;
  }) => Promise<{ error: string | null }>;
  /** Adds + verifies a second identity on the CURRENT user (linking). */
  linkEmail: (email: string) => Promise<{ error: string | null }>;
  linkPhone: (phone: string) => Promise<{ error: string | null }>;
  verifyLinkedOtp: (params: {
    method: AuthMethod;
    identifier: string;
    token: string;
  }) => Promise<VerifyResult>;
  updateProfile: (patch: Partial<Pick<Profile, 'full_name' | 'notification_pref' | 'avatar_url'>>) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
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
          // Enum order is customer < support < admin < super_admin, so this
          // resolves the highest role even when signup also added `customer`.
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

  const signInWithPhone = useCallback(async (rawPhone: string) => {
    const phone = normaliseIndianMobile(rawPhone);
    if (!phone) return { error: 'Enter a valid Indian mobile number' };

    debugAuth('phone-login', 'request');
    const { error } = await supabase.auth.signInWithOtp({
      phone,
      // Login method: never create an account from the login screen.
      options: { shouldCreateUser: false },
    });

  if (error) {
  logAuthError('registration', 'request', error);

  // TEMPORARY DEVELOPMENT DIAGNOSTICS
  console.error('[Registration OTP Diagnostic]', {
    message: error.message,
    status: error.status,
    code: error.code,
  });

  if (isDuplicate(error)) {
    return { error: 'An account already exists with this email. Please sign in.' };
  }

  if (isWeakPassword(error)) {
    return { error: `Choose a stronger password with at least ${PASSWORD_MIN} characters.` };
  }

  if (isRateLimit(error)) {
    return { error: null, rateLimited: true };
  }

  return { error: error.message || 'Could not send the verification email. Please try again.' };
}
    debugAuth('phone-login', 'request:ok');
    return { error: null };
  }, []);

  const signInWithEmail = useCallback(async (email: string) => {
    const cleanEmail = email.toLowerCase().trim();
    if (!EMAIL_RE.test(cleanEmail)) return { error: 'Enter a valid email address' };

    debugAuth('email-login', 'request', { otpType: 'email' });
    // Login identity: an unknown email must never create an account.
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: verificationRedirect(),
      },
    });

    if (error) {
      logAuthError('email-login', 'request', error);
      if (isMissingAccount(error)) return { error: NO_ACCOUNT_EMAIL_MESSAGE };
      if (isRateLimit(error)) return { error: 'Too many attempts. Please wait a minute before retrying.' };
      return { error: 'Could not send the verification email. Please try again.' };
    }
    debugAuth('email-login', 'request:ok', { otpType: 'email' });
    return { error: null };
  }, []);

  const sendRegistrationOtp = useCallback(
    async ({ fullName, email, phone, password, notificationPref }: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
      notificationPref: NotificationPref;
    }) => {
      const cleanName = fullName.trim();
      const cleanEmail = email.toLowerCase().trim();
      const e164 = normaliseIndianMobile(phone);

      if (cleanName.length < 2) return { error: 'Please enter your full name.' };
      if (!EMAIL_RE.test(cleanEmail)) return { error: 'Please enter a valid email address.' };
      if (!e164) return { error: 'Please enter a valid Indian mobile number.' };
      if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
        return { error: `Password must be between ${PASSWORD_MIN} and ${PASSWORD_MAX} characters.` };
      }

      debugAuth('registration', 'request', { otpType: 'signup' });
      // signUp() creates a real Auth user with the chosen password. Supabase
      // sends the confirmation/signup OTP; profile fields travel as trusted
      // metadata and are seeded by handle_new_user(). No password is stored
      // in public.profiles and no password is kept in navigation state.
      const { error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: cleanName.slice(0, 120),
            phone: e164,
            notification_pref: notificationPref,
            signup_source: 'website',
          },
          emailRedirectTo: verificationRedirect(),
        },
      });

      if (error) {
        logAuthError('registration', 'request', error);
        if (isDuplicate(error)) {
          return { error: 'An account already exists with this email. Please sign in.' };
        }
        if (isWeakPassword(error)) {
          return { error: `Choose a stronger password with at least ${PASSWORD_MIN} characters.` };
        }
        if (isRateLimit(error)) {
          // The Auth user may already exist; resend() with type 'signup' can
          // request a fresh code after the server cooldown.
          return { error: null, rateLimited: true };
        }
        return { error: 'Could not send the verification email. Please try again.' };
      }
      debugAuth('registration', 'request:ok', { otpType: 'signup' });
      return { error: null };
    },
    [],
  );

  const accountIdentityExists = useCallback(
    async ({ email, phone }: { email?: string; phone?: string }) => {
      const cleanEmail = email?.trim().toLowerCase() || null;
      const e164 = phone ? normaliseIndianMobile(phone) : null;

      if (!cleanEmail && !e164) return { exists: null, error: 'Enter an email address or mobile number.' };

   const { data, error } = await supabase.rpc('auth_identity_exists', {
  p_email: cleanEmail,
  p_phone: e164,
});

if (import.meta.env.DEV) {
  console.log('[Identity Check]', {
    data,
    dataType: typeof data,
    error: error
      ? {
          code: error.code,
          message: error.message,
          details: error.details,
        }
      : null,
  });
}

if (!error) return { exists: Boolean(data), error: null };

      if (!error) return { exists: Boolean(data), error: null };

      // The RPC is added by 0016_customer_account.sql. Until it is applied,
      // skip the duplicate pre-check rather than probing Supabase Auth with an
      // OTP request, which consumes the signup rate limit and blocks creation.
      const code = String(error.code ?? '');
      const message = errorMessage(error);
      const rpcMissing =
        code === '404' ||
        code === 'PGRST202' ||
        code === '42883' ||
        message.includes('could not find the function') ||
        message.includes('schema cache');

      if (rpcMissing) return { exists: null, error: null };

      logAuthError('identity', 'lookup', error);
      return { exists: null, error: 'We could not check your account right now. Please try again.' };
    },
    [],
  );

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    const cleanEmail = email.toLowerCase().trim();
    if (!EMAIL_RE.test(cleanEmail)) return { error: 'Enter a valid email address' };
    if (!password) return { error: 'Enter your password' };

    debugAuth('password-login', 'request');
    const { error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      logAuthError('password-login', 'request', error);
      if (errorCode(error) === 'invalid_login_credentials' || errorMessage(error).includes('invalid login credentials')) {
        return { error: 'Incorrect email or password.' };
      }
      if (errorMessage(error).includes('email not confirmed')) {
        return { error: 'This email address has not been confirmed yet.' };
      }
      if (isRateLimit(error)) return { error: 'Too many attempts. Please wait a minute before retrying.' };
      return { error: 'Sign in failed. Please try again.' };
    }
    debugAuth('password-login', 'request:ok');
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      void recordUserActivity({
        userId: data.user.id,
        eventType: 'login',
        title: 'Signed in',
        description: 'Signed in with email and password.',
      });
    }
    return { error: null };
  }, []);

  /** Requires an existing authenticated session (e.g. after an OTP login). */
  const setPassword = useCallback(async (password: string) => {
    // Check the live session: context state can lag immediately after OTP
    // verification and navigation.
    const { data, error: lookupError } = await supabase.auth.getUser();
    if (lookupError || !data.user) return { error: 'Sign in before setting a password.' };
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
      return { error: `Password must be between ${PASSWORD_MIN} and ${PASSWORD_MAX} characters.` };
    }

    debugAuth('password', 'update');
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      logAuthError('password', 'update', error);
      if (isWeakPassword(error)) {
        return { error: `Choose a stronger password with at least ${PASSWORD_MIN} characters.` };
      }
      if (isRateLimit(error)) return { error: 'Too many attempts. Please wait before trying again.' };
      return { error: 'Could not save your password. Please try again.' };
    }
    debugAuth('password', 'update:ok');
    return { error: null };
  }, []);

  const reauthenticate = useCallback(async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return { error: 'Sign in before verifying your identity.' };

    debugAuth('reauth', 'request');
    const { error } = await supabase.auth.reauthenticate();
    if (error) {
      logAuthError('reauth', 'request', error);
      if (isRateLimit(error)) return { error: 'Too many attempts. Please wait a minute before retrying.' };
      return { error: 'Could not send the verification code. Please try again.' };
    }
    debugAuth('reauth', 'request:ok');
    return { error: null };
  }, []);

  const verifyReauthOtp = useCallback(async (token: string) => {
    if (!OTP_RE.test(token)) return { error: `Enter the ${OTP_MIN_LENGTH}-digit code` };

    const { data } = await supabase.auth.getUser();
    const email = data.user?.email;
    if (!email) return { error: 'Sign in before verifying your identity.' };

    debugAuth('reauth', 'verify');
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'reauthentication' });
    if (error) {
      logAuthError('reauth', 'verify', error);
      return { error: mapVerifyError(error) };
    }
    debugAuth('reauth', 'verify:ok');
    void recordUserActivity({
      userId: data.user!.id,
      eventType: 'reauthentication',
      title: 'Identity verified',
      description: 'Confirmed identity before a sensitive account change.',
    });
    return { error: null };
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const cleanEmail = email.toLowerCase().trim();
    if (!EMAIL_RE.test(cleanEmail)) return { error: 'Enter a valid email address' };

    debugAuth('admin-recovery', 'request', { otpType: 'recovery' });
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: verificationRedirect('/admin/reset-password'),
    });

    if (error) {
      logAuthError('admin-recovery', 'request', error);
      if (isRateLimit(error)) return { error: 'Too many requests. Please wait before trying again.' };
      return { error: 'Could not send the reset link. Please try again.' };
    }
    return { error: null };
  }, []);

  const sendCustomerRecoveryOtp = useCallback(async (email: string) => {
    const cleanEmail = email.toLowerCase().trim();
    if (!EMAIL_RE.test(cleanEmail)) return { error: 'Enter a valid email address' };

    // resetPasswordForEmail() intentionally does not reveal account existence;
    // the boolean-only RPC lets the UI show the same copy as password login.
    const { exists, error: lookupError } = await accountIdentityExists({ email: cleanEmail });
    if (lookupError) return { error: lookupError };
    if (exists === false) return { error: NO_ACCOUNT_EMAIL_MESSAGE };

    debugAuth('customer-recovery', 'request', { otpType: 'recovery' });
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: verificationRedirect(),
    });

    if (error) {
      logAuthError('customer-recovery', 'request', error);
      if (isRateLimit(error)) return { error: 'Too many attempts. Please wait a minute before retrying.' };
      return { error: 'Could not send the recovery email. Please try again.' };
    }
    debugAuth('customer-recovery', 'request:ok', { otpType: 'recovery' });
    return { error: null };
  }, [accountIdentityExists]);

  const verifyOtp = useCallback(
    async ({ method, identifier, token, flow = 'login' }: {
      method: AuthMethod;
      identifier: string;
      token: string;
      flow?: Extract<OtpFlow, 'registration' | 'login' | 'recovery'>;
    }) => {
      if (!OTP_RE.test(token)) {
        return { error: `Enter the ${OTP_MIN_LENGTH}-digit code` };
      }

      const otpType = method === 'phone'
        ? 'sms'
        : flow === 'registration'
          ? 'signup'
          : flow === 'recovery'
            ? 'recovery'
            : 'email';

      debugAuth('verify', 'request', { flow, otpType });
      const { error } =
        method === 'phone'
          ? await supabase.auth.verifyOtp({
              phone: normaliseIndianMobile(identifier) ?? identifier,
              token,
              type: 'sms',
            })
          : await supabase.auth.verifyOtp({
              email: identifier.toLowerCase().trim(),
              token,
              type: otpType,
            });

      if (error) {
        logAuthError('verify', 'request', error);
        debugAuth('verify', 'result', { flow, otpType, status: error.status ?? 'error' });
        return { error: mapVerifyError(error) };
      }
      debugAuth('verify', 'result', { flow, otpType, status: 'ok' });
      if (flow === 'login') {
        const { data } = await supabase.auth.getUser();
        if (data.user) {
          void recordUserActivity({
            userId: data.user.id,
            eventType: 'login',
            title: 'Signed in',
            description: `Signed in with a ${method} verification code.`,
          });
        }
      }
      return { error: null };
    },
    [],
  );

  /**
   * Account linking (step 1): request an OTP for the NEW identity while the
   * user is already authenticated. Supabase will only attach the identity to
   * this user after the OTP is verified — proof of control of both sides.
   */
  const linkEmail = useCallback(async (email: string) => {
    debugAuth('link-email', 'request', { otpType: 'email_change' });
    const { error } = await supabase.auth.updateUser({ email: email.toLowerCase().trim() });
    if (error) {
      logAuthError('link-email', 'request', error);
      if (isDuplicate(error)) return { error: 'That email is already linked to an account.' };
      if (isRateLimit(error)) return { error: 'Too many attempts. Please wait before retrying.' };
      return { error: 'Could not send the verification code.' };
    }
    return { error: null };
  }, []);

  const linkPhone = useCallback(async (rawPhone: string) => {
    const phone = normaliseIndianMobile(rawPhone);
    if (!phone) return { error: 'Enter a valid Indian mobile number' };

    debugAuth('link-phone', 'request', { otpType: 'phone_change' });
    // Supabase links a phone identity to the session user after OTP verify.
    const { error } = await supabase.auth.updateUser({ phone });
    if (error) {
      logAuthError('link-phone', 'request', error);
      if (isDuplicate(error)) return { error: 'That number is already linked to an account.' };
      if (isRateLimit(error)) return { error: 'Too many attempts. Please wait before retrying.' };
      return { error: 'Could not send the verification code.' };
    }
    return { error: null };
  }, []);

  const resendOtp = useCallback(
    async ({ method, identifier, flow = 'login', emailChangeStep = 'new' }: {
      method: AuthMethod;
      identifier: string;
      flow?: OtpFlow;
      emailChangeStep?: EmailChangeStep;
    }) => {
      debugAuth('resend', 'request', { flow, method, emailChangeStep });

      if (method === 'phone') {
        // Linking must reissue updateUser() so the new type is phone_change.
        if (flow === 'linking') return linkPhone(identifier);
        return signInWithPhone(identifier);
      }

      if (flow === 'linking') {
        // Second secure-email-change confirmation goes to the OLD address.
        if (emailChangeStep === 'current') {
          const { error } = await supabase.auth.resend({
            type: 'email_change',
            email: identifier.toLowerCase().trim(),
            options: { emailRedirectTo: verificationRedirect() },
          });
          if (error) {
            logAuthError('resend', 'email_change', error);
            return { error: mapVerifyError(error) };
          }
          return { error: null };
        }
        // Reissue updateUser() so verification still expects email_change.
        return linkEmail(identifier);
      }

      if (flow === 'registration') {
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email: identifier.toLowerCase().trim(),
          options: { emailRedirectTo: verificationRedirect() },
        });
        if (error) {
          logAuthError('resend', 'signup', error);
          if (isRateLimit(error)) return { error: 'Too many attempts. Please wait a minute before retrying.' };
          return { error: 'Could not send a new code. Please try again.' };
        }
        return { error: null };
      }

      if (flow === 'recovery') return sendCustomerRecoveryOtp(identifier);
      return signInWithEmail(identifier);
    },
    [linkPhone, signInWithPhone, linkEmail, sendCustomerRecoveryOtp, signInWithEmail],
  );

  const verifyLinkedOtp = useCallback(
    async ({ method, identifier, token }: { method: AuthMethod; identifier: string; token: string }): Promise<VerifyResult> => {
      if (!OTP_RE.test(token)) {
        return { error: `Enter the ${OTP_MIN_LENGTH}-digit code` };
      }

      const otpType = method === 'phone' ? 'phone_change' : 'email_change';
      debugAuth('verify-link', 'request', { otpType });
      // updateUser() queues the identity change; verifyOtp confirms it.
      const { error } =
        method === 'phone'
          ? await supabase.auth.verifyOtp({
              phone: normaliseIndianMobile(identifier) ?? identifier,
              token,
              type: 'phone_change',
            })
          : await supabase.auth.verifyOtp({
              email: identifier.toLowerCase().trim(),
              token,
              type: 'email_change',
            });

      if (error) {
        logAuthError('verify-link', 'request', error);
        debugAuth('verify-link', 'result', { otpType, status: error.status ?? 'error' });
        return { error: mapVerifyError(error) };
      }
      debugAuth('verify-link', 'result', { otpType, status: 'ok' });

      // Give the trigger a moment, then use the LIVE user to avoid stale state.
      await new Promise((r) => setTimeout(r, 400));
      const { data } = await supabase.auth.getUser();
      if (data.user) await loadProfile(data.user.id);

      const needsSecondConfirmation = method === 'email' && Boolean(data.user?.new_email);
      if (needsSecondConfirmation) {
        debugAuth('verify-link', 'second-confirmation-required', { otpType: 'email_change' });
      }
      return {
        error: null,
        needsSecondConfirmation,
        currentEmail: needsSecondConfirmation ? (data.user?.email ?? identifier) : undefined,
      };
    },
    [loadProfile],
  );

  const updateProfile = useCallback(
    async (patch: Partial<Pick<Profile, 'full_name' | 'notification_pref' | 'avatar_url'>>) => {
      if (!user) return { error: 'Not signed in' };

      // Whitelisted columns only — mass assignment is impossible here and
      // the DB trigger blocks any attempt to touch identity fields.
      const { error } = await supabase
        .from('profiles')
        .update({
          ...(patch.full_name !== undefined ? { full_name: patch.full_name.trim() } : {}),
          ...(patch.notification_pref !== undefined ? { notification_pref: patch.notification_pref } : {}),
          ...(patch.avatar_url !== undefined ? { avatar_url: patch.avatar_url } : {}),
        })
        .eq('id', user.id);

      if (error) return { error: 'Could not save changes. Please try again.' };
      void recordUserActivity({
        userId: user.id,
        eventType: 'profile_updated',
        title: 'Profile updated',
        description: 'Account profile details were changed.',
      });
      await loadProfile(user.id);
      return { error: null };
    },
    [user, loadProfile],
  );

  const signOut = useCallback(async () => {
    const userId = user?.id ?? (await supabase.auth.getUser()).data.user?.id;
    if (userId) {
      void recordUserActivity({
        userId,
        eventType: 'logout',
        title: 'Signed out',
        description: 'Signed out of the account.',
      });
    }
    await supabase.auth.signOut();
    setProfile(null);
    setRole('customer');
  }, [user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      profile,
      role,
      loading,
      profileLoading,
      signInWithPhone,
      signInWithEmail,
      sendRegistrationOtp,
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
      refreshProfile: async () => {
        if (user) await loadProfile(user.id);
      },
    }),
    [
      user,
      session,
      profile,
      role,
      loading,
      profileLoading,
      signInWithPhone,
      signInWithEmail,
      sendRegistrationOtp,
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
      loadProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}

/** Notification preference helper — only verified channels are usable. */
export function usableChannels(profile: Profile | null): Array<'sms' | 'email'> {
  if (!profile) return [];
  const pref: NotificationPref = profile.notification_pref;
  const channels: Array<'sms' | 'email'> = pref === 'both' ? ['sms', 'email'] : pref === 'sms' ? ['sms'] : ['email'];
  return channels.filter((c) => (c === 'sms' ? profile.phone_verified : profile.email_verified));
}
