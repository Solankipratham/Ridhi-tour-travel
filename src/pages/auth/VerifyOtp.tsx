import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ShieldCheck, RefreshCw } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Alert } from '@/components/ui';
import {
  useAuth,
  OTP_EXPIRY_MINUTES,
  OTP_MAX_LENGTH,
  OTP_MIN_LENGTH,
  RESEND_COOLDOWN_SECONDS,
  type EmailChangeStep,
  type OtpFlow,
} from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import { requestEmail } from '@/lib/email';
import { isSupabaseConfigured } from '@/lib/supabase';

interface OtpLocationState {
  method?: 'phone' | 'email';
  identifier?: string;
  from?: string;
  /** Linking mode: verifying an ADDITIONAL identity on an existing session. */
  linking?: boolean;
  /** Login/password-reset flows must not re-run registration profile saving. */
  login?: boolean;
  registration?: boolean;
  passwordReset?: boolean;
  originalFrom?: string;
  /** Second step of secure email change: code goes to the OLD address. */
  emailChangeStep?: EmailChangeStep;
  /** Profile details captured at registration, saved after verification. */
  pendingProfile?: { fullName: string; notificationPref: 'sms' | 'email' | 'both' };
  /** Soft notice when the first real OTP request was rate-limited. */
  notice?: string;
}

export default function VerifyOtp() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as OtpLocationState | null) ?? {};

  const {
    verifyOtp,
    verifyLinkedOtp,
    resendOtp,
    completeCustomerRegistration,
    pendingRegistrationEmail,
    cancelCustomerRegistration,
  } = useAuth();

  const method = state.method ?? 'phone';
  const identifier = state.identifier ?? '';
  const from = state.from ?? '/account';
  const linking = Boolean(state.linking);
  const passwordReset = Boolean(state.passwordReset);
  const registration = Boolean(state.registration);
  const emailChangeStep: EmailChangeStep = state.emailChangeStep ?? 'new';
  const notice = state.notice ?? '';

  const flow: OtpFlow = linking
    ? 'linking'
    : registration
      ? 'registration'
      : passwordReset
        ? 'recovery'
        : 'login';
  // Registration uses the OTP-first backend flow, never Supabase's signup OTP.
  const verificationFlow = flow === 'recovery' ? 'recovery' : 'login';
  const registrationDraftReady = !registration ||
    pendingRegistrationEmail === identifier.toLowerCase().trim();

  const [digits, setDigits] = useState<string[]>(Array(OTP_MAX_LENGTH).fill(''));
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [resendMsg, setResendMsg] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [attemptCooldown, setAttemptCooldown] = useState(0);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);

  // Redirect if someone lands here without an identifier.
  useEffect(() => {
    if (!identifier) navigate('/login', { replace: true });
  }, [identifier, navigate]);

  // Initial autofocus — keyboard users can paste or type immediately.
  useEffect(() => {
    if (!identifier) return;
    const id = window.setTimeout(() => inputsRef.current[0]?.focus(), 60);
    return () => window.clearTimeout(id);
  }, [identifier]);

  // Resend cooldown timer.
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  useEffect(() => {
    if (attemptCooldown <= 0) return;
    const id = window.setInterval(() => setAttemptCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(id);
  }, [attemptCooldown]);

  const clearDigits = useCallback(() => {
    setDigits(Array(OTP_MAX_LENGTH).fill(''));
    window.setTimeout(() => inputsRef.current[0]?.focus(), 0);
  }, []);

  const submit = useCallback(
    async (code: string) => {
      if (code.length < OTP_MIN_LENGTH || code.length > OTP_MAX_LENGTH || verifying) return;
      if (attemptCooldown > 0) {
        setError(`Too many incorrect codes. Try again in ${attemptCooldown}s.`);
        clearDigits();
        return;
      }
      setVerifying(true);
      setError('');

      try {
        if (linking) {
          const linkResult = await verifyLinkedOtp({ method, identifier, token: code });
          if (linkResult.error) {
            const attempts = failedAttempts + 1;
            setFailedAttempts(attempts);
            if (attempts >= 5) setAttemptCooldown(60);
            setError(attempts >= 5 ? 'Too many incorrect codes. Try again in 60s.' : linkResult.error);
            clearDigits();
            return;
          }

          // Secure email change (double_confirm_changes = true) sends a second
          // code to the old address. Do not claim success until it is confirmed.
          if (linkResult.needsSecondConfirmation && linkResult.currentEmail) {
            navigate('/verify-otp', {
              replace: true,
              state: {
                method: 'email',
                identifier: linkResult.currentEmail,
                linking: true,
                emailChangeStep: 'current',
                from,
                notice: 'Enter the code sent to your current email address to finish the change.',
              },
            });
            return;
          }

          navigate('/account/settings', { replace: true, state: { linked: true } });
          return;
        }

        if (registration) {
          if (!registrationDraftReady) {
            setError('Your registration details are no longer available. Please register again.');
            return;
          }

          // Only now are the Auth user, profile and session created. The
          // password is read from AuthProvider memory inside this call.
          const result = await completeCustomerRegistration({
            email: identifier,
            token: code,
          });
          if (result.error) {
            const attempts = failedAttempts + 1;
            setFailedAttempts(attempts);
            if (attempts >= 5) setAttemptCooldown(60);
            setError(attempts >= 5 ? 'Too many incorrect codes. Try again in 60s.' : result.error);
            clearDigits();
            return;
          }

          if (isSupabaseConfigured) {
            void requestEmail('send-welcome-email', {
              ...(state.pendingProfile?.fullName ? { name: state.pendingProfile.fullName } : {}),
            });
          }

          navigate(from, { replace: true });
          return;
        }

        const result = await verifyOtp({ method, identifier, token: code, flow: verificationFlow });
        if (result.error) {
          const attempts = failedAttempts + 1;
          setFailedAttempts(attempts);
          if (attempts >= 5) setAttemptCooldown(60);
          setError(attempts >= 5 ? 'Too many incorrect codes. Try again in 60s.' : result.error);
          clearDigits();
          return;
        }

        // The verified recovery session authorizes the Supabase password update.
        if (passwordReset) {
          navigate('/reset-password', {
            replace: true,
            state: {
              email: identifier,
              from: state.originalFrom ?? from,
              recoveryVerified: true,
            },
          });
          return;
        }

        navigate(from, { replace: true });
      } finally {
        setVerifying(false);
      }
    },
    [
      verifying,
      failedAttempts,
      attemptCooldown,
      linking,
      verifyLinkedOtp,
      verifyOtp,
      completeCustomerRegistration,
      method,
      identifier,
      flow,
      verificationFlow,
      navigate,
      passwordReset,
      state.originalFrom,
      from,
      registration,
      registrationDraftReady,
      state.pendingProfile,
      clearDigits,
    ],
  );

  const setDigit = (index: number, value: string) => {
    const cleaned = value.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    // Support pasting the full code into any box. A complete paste submits
    // immediately; a partial paste lets the customer finish typing.
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, OTP_MAX_LENGTH).split('');
      const next = Array(OTP_MAX_LENGTH).fill('');
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setDigits(next);
      const target = Math.min(chars.length, OTP_MAX_LENGTH - 1);
      inputsRef.current[target]?.focus();
      if (chars.length === OTP_MAX_LENGTH) void submit(chars.join(''));
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);

    if (index < OTP_MAX_LENGTH - 1) inputsRef.current[index + 1]?.focus();
  };

  const onKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      inputsRef.current[index - 1]?.focus();
    }
    if (e.key === 'ArrowLeft' && index > 0) inputsRef.current[index - 1]?.focus();
    if (e.key === 'ArrowRight' && index < OTP_MAX_LENGTH - 1) inputsRef.current[index + 1]?.focus();
  };

  const onResend = async () => {
    if (cooldown > 0) return;
    if (registration && !registrationDraftReady) {
      setError('Your registration details are no longer available. Please register again.');
      return;
    }
    setResendMsg('');
    setError('');
    setFailedAttempts(0);
    setAttemptCooldown(0);
    clearDigits();
    const result = await resendOtp({ method, identifier, flow, emailChangeStep });
    if (result.error) {
      setError(result.error);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      return;
    }
    if (result.rateLimited) {
      const wait = result.retryAfterSeconds ?? RESEND_COOLDOWN_SECONDS;
      setResendMsg(`Your previous code is still valid. You can request another in ${wait}s.`);
      setCooldown(wait);
      return;
    }
    setResendMsg('A new code has been sent. Your previous code no longer works.');
    setCooldown(RESEND_COOLDOWN_SECONDS);
  };

  if (!identifier) return null;

  const digitsOnly = identifier.replace(/\D/g, '');
  const masked =
    method === 'phone'
      ? `+91 ${digitsOnly.slice(-4).padStart(10, 'X')}`
      : identifier.replace(/^(.{2})[^@]*(@.*)$/, '$1***$2');
  const codeLength = digits.join('').length;

  return (
    <>
      <Seo
        title="Enter verification code"
        description="Enter the one-time code from your email or SMS to continue."
        path="/verify-otp"
        noindex
      />

      <div className="flex min-h-screen items-center justify-center bg-navy-50/50 px-5 py-12">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="w-full max-w-md rounded-3xl border border-navy-100 bg-white p-7 shadow-card sm:p-9"
        >
          <Link
            to={registration ? '/register' : '/login'}
            onClick={registration ? cancelCustomerRegistration : undefined}
            className="mb-6 inline-flex items-center gap-1.5 text-sm text-navy-500 hover:text-navy-800"
          >
            <ArrowLeft size={15} aria-hidden /> {registration ? 'Back to registration' : 'Back to sign in'}
          </Link>

          <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-950 text-gold-400">
            <ShieldCheck size={24} aria-hidden />
          </span>

          <h1 className="mb-1 font-display text-2xl font-semibold text-navy-950">
            {linking ? 'Verify your new identity' : passwordReset ? 'Confirm your email' : 'Enter your code'}
          </h1>
          <p className="mb-6 text-sm leading-relaxed text-navy-600">
            {notice && passwordReset ? (
              <>
                Enter the recovery code for <strong className="text-navy-900">{masked}</strong> if one arrived.
              </>
            ) : notice ? (
              <>{notice}</>
            ) : (
              <>
                We sent a {OTP_MIN_LENGTH}-digit code to <strong className="text-navy-900">{masked}</strong>.
                {method === 'email' && ' Check your inbox (and spam folder).'}
              </>
            )}
          </p>

          {notice && (
            <div className="mb-4">
              <Alert type="info">{notice}</Alert>
            </div>
          )}
          {registration && !registrationDraftReady && (
            <div className="mb-4">
              <Alert type="error">
                Your registration details are no longer available after a page reload. Please{' '}
                <Link to="/register" onClick={cancelCustomerRegistration} className="font-semibold underline">
                  register again
                </Link>.
              </Alert>
            </div>
          )}
          {error && (
            <div className="mb-4">
              <Alert type="error">{error}</Alert>
            </div>
          )}
          {resendMsg && (
            <div className="mb-4">
              <Alert type="success">{resendMsg}</Alert>
            </div>
          )}

          <div
            className="mb-6 flex gap-1.5 sm:gap-2"
            role="group"
            aria-label={`${OTP_MIN_LENGTH}-digit verification code`}
          >
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => {
                  inputsRef.current[i] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete={i === 0 ? 'one-time-code' : 'off'}
                pattern="\d*"
                maxLength={1}
                aria-label={`Digit ${i + 1}`}
                value={d}
                onChange={(e) => setDigit(i, e.target.value)}
                onKeyDown={(e) => onKeyDown(i, e)}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData('text').replace(/\D/g, '');
                  if (pasted.length > 1) {
                    e.preventDefault();
                    setDigit(i, pasted);
                  }
                }}
                disabled={verifying}
                className={cn(
                  'h-13 w-full min-w-0 rounded-xl border-2 bg-navy-50/50 text-center font-display text-xl font-bold text-navy-950 transition-all focus:border-gold-500 focus:bg-white focus:outline-none disabled:opacity-60',
                  error && 'border-red-300',
                  d && 'border-navy-300 bg-white',
                )}
                style={{ height: '3.25rem' }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => void submit(digits.join(''))}
            disabled={
              codeLength < OTP_MIN_LENGTH ||
              codeLength > OTP_MAX_LENGTH ||
              verifying ||
              !registrationDraftReady
            }
            className="btn-primary w-full !py-3"
          >
            {verifying ? 'Verifying…' : 'Verify and continue'}
          </button>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-navy-500">
              Didn't receive it?{' '}
              {cooldown > 0 ? (
                <span className="text-navy-500">Resend in {cooldown}s</span>
              ) : (
                <button
                  type="button"
                  onClick={() => void onResend()}
                  disabled={!registrationDraftReady}
                  className="inline-flex items-center gap-1 font-semibold text-gold-700 hover:underline disabled:cursor-not-allowed disabled:opacity-60 disabled:no-underline"
                >
                  <RefreshCw size={13} aria-hidden /> Resend code
                </button>
              )}
            </span>
            <button
              type="button"
              onClick={() => navigate('/login', { replace: true, state: { from: state.originalFrom ?? from } })}
              className="font-semibold text-navy-500 hover:text-navy-800"
            >
              Change {method === 'phone' ? 'number' : 'email'}
            </button>
          </div>

          <p className="mt-6 rounded-lg bg-navy-50 px-3 py-2.5 text-center text-xs text-navy-500">
            This code expires in {OTP_EXPIRY_MINUTES} minutes and is rate-limited for your security.
            {registration
              ? ' Your account is created only after this code is verified.'
              : ' Your session is restored automatically.'}
          </p>
        </motion.div>
      </div>
    </>
  );
}
