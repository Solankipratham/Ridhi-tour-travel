import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Phone, Mail, ArrowRight, ShieldCheck, Lock, KeyRound, ArrowLeft } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Alert } from '@/components/ui';
import { BrandLogo } from '@/components/BrandLogo';
import { useAuth } from '@/context/AuthContext';
import { cn, normaliseIndianMobile } from '@/lib/utils';
import { TRAVEL_IMAGE_BACKGROUND } from '@/lib/imageFallbacks';
import { SITE } from '@/lib/constants';
import { useOptionalBusiness } from '@/context/SettingsContext';
import { WhatsAppLink } from '@/components/whatsapp/WhatsAppLink';
import { passwordSchema } from '@/lib/validation';

type Method = 'password' | 'email' | 'phone';

interface LoginLocationState {
  from?: string;
  intent?: string;
  passwordReset?: boolean;
}


/**
 * Customer login. Three real Supabase paths:
 *  1. email + password (returning customers who set a password)
 *  2. email OTP (passwordless accounts / forgotten password)
 *  3. phone OTP (legacy passwordless accounts)
 * None of them silently create an account.
 */
export default function Login() {
  const {
    signInWithPassword,
    signInWithEmail,
    signInWithPhone,
    sendCustomerRecoveryOtp,
    setPassword,
    user,
    loading,
  } = useAuth();
  const business = useOptionalBusiness();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LoginLocationState | null) ?? {};
  const from = state.from ?? '/account';

  const [method, setMethod] = useState<Method>('password');
  const [identifier, setIdentifier] = useState('');
  const [password, setPasswordInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [noAccount, setNoAccount] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetStage, setResetStage] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    if (state.passwordReset) {
      setResetStage(true);
      return;
    }
    navigate(from, { replace: true });
  }, [user, loading, from, navigate, state.passwordReset]);

  const clearMessages = () => {
    setError('');
    setNotice('');
    setNoAccount(false);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearMessages();

    const email = identifier.trim().toLowerCase();
    if (method === 'password') {
      if (!email) return setError('Enter your email address.');
      if (!password) return setError('Enter your password.');
    }

    if (method === 'phone') {
      const phone = normaliseIndianMobile(identifier);
      if (!phone) return setError('Enter a valid Indian mobile number.');
      setSubmitting(true);
      try {
        const result = await signInWithPhone(phone);
        if (result.error) {
          if (result.error.startsWith('No account found')) setNoAccount(true);
          setError(result.error);
          return;
        }
        navigate('/verify-otp', { state: { method: 'phone', identifier: phone, from } });
      } catch {
        setError('Something went wrong. Please try again.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (method === 'email') {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setError('Enter a valid email address.');
      setSubmitting(true);
      try {
        const result = await signInWithEmail(email);
        if (result.error) {
          if (result.error.startsWith('No account found')) setNoAccount(true);
          setError(result.error);
          return;
        }
        navigate('/verify-otp', { state: { method: 'email', identifier: email, from, login: true } });
      } catch {
        setError('Something went wrong. Please try again.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const result = await signInWithPassword(email, password);
      if (result.error) {
        setError(
          result.error === 'Incorrect email or password.'
            ? 'Incorrect email or password. If you signed up with OTP, use “Email me a code” below.'
            : result.error,
        );
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const onForgotPassword = async () => {
    clearMessages();
    const email = identifier.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setError('Enter your email address first, then request a code.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await sendCustomerRecoveryOtp(email);
      if (result.error) {
        if (result.error.startsWith('No account found')) setNoAccount(true);
        setError(result.error);
        return;
      }
      navigate('/verify-otp', {
        state: {
          method: 'email',
          identifier: email,
          from: '/login',
          originalFrom: from,
          passwordReset: true,
          login: true,
          notice: 'Enter the recovery code from your email to set a new password.',
        },
      });
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const onSavePassword = async (e: FormEvent) => {
    e.preventDefault();
    clearMessages();
    const parsed = passwordSchema.safeParse({ password: newPassword, confirm: confirmPassword });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Choose a valid password.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await setPassword(newPassword);
      if (result.error) {
        setError(result.error);
        return;
      }
      setNotice('Password saved. You can sign in with it next time.');
      window.setTimeout(() => navigate(from, { replace: true }), 1200);
    } catch {
      setError('Could not save your password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Seo
        title={resetStage ? 'Set a new password' : 'Sign in'}
        description="Sign in to Riddhi Tour & Travels with a password or a secure email/phone OTP."
        path="/login"
        noindex
      />

      <div className="grid min-h-screen lg:grid-cols-2">
        {/* Brand panel */}
        <div className="relative hidden overflow-hidden bg-navy-950 lg:block">
          <div
            aria-hidden
            className="absolute inset-0 opacity-30"
            style={{
              backgroundImage: TRAVEL_IMAGE_BACKGROUND,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          />
          <div className="relative flex h-full flex-col justify-between p-12">
            <Link to="/" className="flex items-center gap-2.5">
              <BrandLogo size="lg" tone="dark" className="h-10 sm:h-11" alt={SITE.name} />
              <span className="font-display text-lg font-semibold text-white">
                Riddhi <span className="text-gold-400">Tour &amp; Travels</span>
              </span>
            </Link>

            <div>
              <h2 className="max-w-md font-display text-3xl font-semibold leading-tight text-white">
                Your trips, bookings and receipts — all in one secure place.
              </h2>
              <ul className="mt-6 space-y-3 text-sm text-navy-200">
                <li className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> Password sign-in with OTP fallback
                </li>
                <li className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> Verified phone &amp; email only
                </li>
                <li className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> Real booking data from Supabase
                </li>
              </ul>
            </div>

            <p className="text-xs text-navy-500">
              Need help?{' '}
              <WhatsAppLink
                message="Hello, I need help signing in to Riddhi Travels."
                number={business?.whatsapp}
                className="text-gold-400 underline"
              >
                WhatsApp us
              </WhatsAppLink>
            </p>
          </div>
        </div>

        {/* Form panel */}
        <div className="flex items-center justify-center px-5 py-12 sm:px-10">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="w-full max-w-md"
          >
            <Link to="/" className="mb-8 inline-flex items-center gap-2 lg:hidden">
              <BrandLogo size="md" tone="light" className="h-9" alt={SITE.name} />
              <span className="font-display font-semibold text-navy-950">Riddhi Travels</span>
            </Link>

            {resetStage ? (
              <>
                <Link to="/login" className="mb-6 inline-flex items-center gap-1.5 text-sm text-navy-500 hover:text-navy-800">
                  <ArrowLeft size={15} aria-hidden /> Back to sign in
                </Link>
                <p className="section-eyebrow mb-2">Email verified</p>
                <h1 className="mb-1 font-display text-3xl font-semibold text-navy-950">Set a new password</h1>
                <p className="mb-7 text-sm text-navy-600">
                  Your email code was verified. Choose a password for faster next-time sign-in.
                </p>

                {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
                {notice && <div className="mb-4"><Alert type="success">{notice}</Alert></div>}

                <form onSubmit={onSavePassword} noValidate className="space-y-4">
                  <div>
                    <label htmlFor="new-password" className="label">New password</label>
                    <input
                      id="new-password"
                      type="password"
                      className="input"
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={72}
                      value={newPassword}
                      onChange={(e) => { setNewPassword(e.target.value); clearMessages(); }}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="confirm-password" className="label">Confirm password</label>
                    <input
                      id="confirm-password"
                      type="password"
                      className="input"
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={72}
                      value={confirmPassword}
                      onChange={(e) => { setConfirmPassword(e.target.value); clearMessages(); }}
                      required
                    />
                  </div>
                  <button type="submit" disabled={submitting} className="btn-primary w-full !py-3">
                    {submitting ? 'Saving…' : (<>Save password <ArrowRight size={16} aria-hidden /></>)}
                  </button>
                </form>
                <button
                  type="button"
                  onClick={() => navigate(from, { replace: true })}
                  className="mt-4 w-full text-center text-sm font-semibold text-navy-500 hover:text-navy-800"
                >
                  Skip for now
                </button>
              </>
            ) : (
              <>
                <p className="section-eyebrow mb-2">Welcome back</p>
                <h1 className="mb-1 font-display text-3xl font-semibold text-navy-950">Sign in to your account</h1>
                <p className="mb-7 text-sm text-navy-600">
                  Use your password, or request a secure one-time code.
                </p>

                {/* Method switch */}
                <div className="mb-6 grid grid-cols-3 gap-1.5 rounded-xl bg-navy-50 p-1.5" role="tablist" aria-label="Login method">
                  {([
                    ['password', 'Password', Lock],
                    ['email', 'Email OTP', Mail],
                    ['phone', 'Phone OTP', Phone],
                  ] as const).map(([key, label, Icon]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={method === key}
                      onClick={() => { setMethod(key); clearMessages(); }}
                      className={cn(
                        'flex items-center justify-center gap-1.5 rounded-lg px-2 py-2.5 text-xs font-semibold transition-all sm:text-sm',
                        method === key ? 'bg-white text-navy-950 shadow-sm' : 'text-navy-500 hover:text-navy-800',
                      )}
                    >
                      <Icon size={14} aria-hidden /> {label}
                    </button>
                  ))}
                </div>

                {error && (
                  <div className="mb-4 space-y-3">
                    <Alert type="error">{error}</Alert>
                    {noAccount && (
                      <Link to="/register" state={{ from }} className="btn-outline w-full">
                        Create an account
                      </Link>
                    )}
                  </div>
                )}

                <form onSubmit={onSubmit} noValidate>
                  <div>
                    <label htmlFor="login-identifier" className="label">
                      {method === 'phone' ? 'Indian mobile number' : 'Email address'}
                    </label>
                    {method === 'phone' ? (
                      <div className="flex items-stretch gap-2">
                        <span className="flex items-center rounded-lg border border-navy-200 bg-navy-50 px-3 text-sm font-semibold text-navy-600">
                          🇮🇳 +91
                        </span>
                        <input
                          id="login-identifier"
                          className="input"
                          inputMode="tel"
                          autoComplete="tel"
                          placeholder="98765 43210"
                          maxLength={16}
                          value={identifier}
                          onChange={(e) => { setIdentifier(e.target.value); clearMessages(); }}
                          required
                        />
                      </div>
                    ) : (
                      <input
                        id="login-identifier"
                        type="email"
                        className="input"
                        autoComplete="email"
                        placeholder="you@example.com"
                        maxLength={254}
                        value={identifier}
                        onChange={(e) => { setIdentifier(e.target.value); clearMessages(); }}
                        required
                      />
                    )}
                  </div>

                  {method === 'password' && (
                    <div className="mt-4">
                      <div className="mb-1.5 flex items-center justify-between gap-3">
                        <label htmlFor="login-password" className="label !mb-0">Password</label>
                        <button
                          type="button"
                          onClick={() => void onForgotPassword()}
                          disabled={submitting}
                          className="text-xs font-semibold text-gold-700 hover:underline disabled:opacity-60"
                        >
                          Forgot password? Email me a code
                        </button>
                      </div>
                      <input
                        id="login-password"
                        type="password"
                        className="input"
                        autoComplete="current-password"
                        minLength={8}
                        maxLength={72}
                        value={password}
                        onChange={(e) => { setPasswordInput(e.target.value); clearMessages(); }}
                        required
                      />
                    </div>
                  )}

                  <button type="submit" disabled={!identifier.trim() || submitting} className="btn-primary mt-5 w-full !py-3">
                    {submitting
                      ? (method === 'password' ? 'Signing in…' : 'Sending code…')
                      : method === 'password' ? (<>Sign in <ArrowRight size={16} aria-hidden /></>) : (<>Send login code <ArrowRight size={16} aria-hidden /></>)}
                  </button>
                </form>

                <div className="mt-5 flex items-center gap-2 text-xs text-navy-500">
                  <Lock size={13} className="shrink-0" aria-hidden />
                  Real Supabase authentication. We never store passwords in the database.
                </div>

                <p className="mt-6 text-center text-sm text-navy-600">
                  New to {SITE.shortName}?{' '}
                  <Link to="/register" state={{ from }} className="font-semibold text-gold-700 hover:underline">
                    Create an account
                  </Link>
                </p>
              </>
            )}

            <p className="mt-6 text-center text-xs text-navy-500">
              <KeyRound size={12} className="mr-1 inline" aria-hidden /> Protected by Supabase Auth and Row Level Security.
            </p>
          </motion.div>
        </div>
      </div>
    </>
  );
}
