import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck, Lock, ArrowRight, Mail, KeyRound } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { BrandLogo } from '@/components/BrandLogo';
import { Alert } from '@/components/ui';
import { SITE, isAdminEmail } from '@/lib/constants';
import { useAuth, OTP_MAX_LENGTH, OTP_MIN_LENGTH } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { fadeUpSmall } from '@/lib/motionVariants';

type Mode = 'password' | 'code';
type Step = 'identifier' | 'otp';

/** Client-side resend cooldown for the admin sign-in code (seconds). */
const RESEND_COOLDOWN_SECONDS = 30;

/**
 * Independent admin login route (/admin/login).
 *
 * Primary sign-in is REAL Supabase email/password auth. An email OTP fallback
 * remains available for accounts created without a password; requesting that
 * code first checks the central `ADMIN_EMAILS` allowlist and applies a resend
 * cooldown. In both cases, access to /admin/* additionally requires an
 * `admin` / `super_admin` row in public.user_roles — a database-assigned role
 * that public signup cannot create. Edge Functions re-check that role
 * server-side, so the allowlist is a convenience guard only.
 */
export default function AdminLogin() {
  const {
    user,
    role,
    loading,
    signInWithPassword,
    signInWithEmail,
    verifyOtp,
    signOut,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { denied?: boolean; from?: string; passwordUpdated?: boolean } | null;
  const denied = state?.denied;
  const passwordUpdated = state?.passwordUpdated;

  const [mode, setMode] = useState<Mode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<Step>('identifier');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const isAdmin = role === 'admin' || role === 'super_admin';
  const destination = state?.from?.startsWith('/admin') && state.from !== '/admin/login'
    ? state.from
    : '/admin';

  useEffect(() => {
    if (loading) return;
    if (user && isAdmin) navigate(destination, { replace: true });
  }, [user, isAdmin, loading, navigate, destination]);

  /** Re-read the database role after a fresh sign-in before allowing entry. */
  const confirmAdminRole = async (): Promise<boolean> => {
    const { data: { user: me } } = await supabase.auth.getUser();
    if (!me) return false;

    const { data: roleRow } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', me.id)
      .order('role', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (roleRow?.role === 'admin' || roleRow?.role === 'super_admin') return true;

    // Do not leave a non-admin customer session active after a failed admin login.
    await signOut();
    setError('This account does not have administrator access.');
    return false;
  };

  const onPasswordSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await signInWithPassword(email.trim().toLowerCase(), password);
      if (result.error) {
        setError(result.error);
        return;
      }
      // AuthContext loads the role via onAuthStateChange; give it a moment,
      // then verify from the database before redirecting.
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (await confirmAdminRole()) navigate(destination, { replace: true });
    } finally {
      setBusy(false);
    }
  };

  /**
   * Requests a sign-in code. The central allowlist is checked FIRST so only
   * an authorised administrator address can trigger an OTP email — a public
   * UX/abuse guard, not the security boundary (see `confirmAdminRole`).
   */
  const requestCode = async (): Promise<boolean> => {
    const target = email.trim().toLowerCase();
    if (!isAdminEmail(target)) {
      setError('This email address is not authorised for administrator sign-in.');
      return false;
    }
    const result = await signInWithEmail(target);
    if (result.error) {
      setError(result.error);
      return false;
    }
    setCooldown(RESEND_COOLDOWN_SECONDS);
    setStep('otp');
    return true;
  };

  const onRequestCode = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await requestCode();
    } finally {
      setBusy(false);
    }
  };

  const onResendCode = async () => {
    if (cooldown > 0 || busy) return;
    setError('');
    setBusy(true);
    try {
      if (await requestCode()) setOtp('');
    } finally {
      setBusy(false);
    }
  };

  const onVerifyCode = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await verifyOtp({ method: 'email', identifier: email.trim().toLowerCase(), token: otp });
      if (result.error) {
        setError(result.error);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (await confirmAdminRole()) navigate(destination, { replace: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Seo title="Admin sign in" description="Administrator access to Riddhi Tour & Travels." path="/admin/login" noindex />

      <div className="flex min-h-screen items-center justify-center bg-navy-950 px-5 py-12">
        <motion.div
          {...fadeUpSmall}
          className="w-full max-w-md rounded-3xl border border-navy-100 bg-white p-7 shadow-2xl sm:p-9"
        >
          <Link to="/" className="mb-6 inline-flex items-center gap-2 text-sm text-navy-500 hover:text-navy-800">
            ← Back to website
          </Link>

          <div className="mb-5 flex items-center gap-3">
            <BrandLogo size="lg" tone="light" alt={SITE.name} />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-navy-700">
              <ShieldCheck size={12} aria-hidden /> Admin access
            </span>
          </div>

          <h1 className="mb-1 font-display text-2xl font-semibold text-navy-950">Admin sign in</h1>
          <p className="mb-6 text-sm text-navy-600">
            Authorised personnel only. All actions are recorded in the audit log.
          </p>

          {denied && (
            <div className="mb-4">
              <Alert type="error">You don't have administrator access to this area.</Alert>
            </div>
          )}
          {passwordUpdated && (
            <div className="mb-4">
              <Alert type="success">Password updated. Sign in with your new password.</Alert>
            </div>
          )}
          {error && (
            <div className="mb-4">
              <Alert type="error">{error}</Alert>
            </div>
          )}

          <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-navy-50 p-1.5" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'password'}
              onClick={() => { setMode('password'); setError(''); setStep('identifier'); }}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-all ${mode === 'password' ? 'bg-white text-navy-950 shadow-sm' : 'text-navy-500'}`}
            >
              <KeyRound size={15} aria-hidden /> Password
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'code'}
              onClick={() => { setMode('code'); setError(''); setStep('identifier'); }}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-all ${mode === 'code' ? 'bg-white text-navy-950 shadow-sm' : 'text-navy-500'}`}
            >
              <Mail size={15} aria-hidden /> Email code
            </button>
          </div>

          {mode === 'password' ? (
            <form onSubmit={onPasswordSignIn} noValidate className="space-y-4">
              <div>
                <label htmlFor="adm-email" className="label">Admin email</label>
                <input
                  id="adm-email"
                  className="input"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="adm-password" className="label mb-0">Password</label>
                  <Link
                    to={`/admin/reset-password?email=${encodeURIComponent(email.trim())}`}
                    className="text-xs font-semibold text-gold-700 hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <input
                  id="adm-password"
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              <button type="submit" disabled={busy || !email || !password} className="btn-primary w-full !py-3">
                {busy ? 'Signing in…' : (<>Sign in <ArrowRight size={16} aria-hidden /></>)}
              </button>
            </form>
          ) : step === 'identifier' ? (
            <form onSubmit={onRequestCode} noValidate className="space-y-4">
              <div>
                <label htmlFor="adm-code-email" className="label">Admin email</label>
                <input
                  id="adm-code-email"
                  className="input"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={busy || email.length < 5 || cooldown > 0}
                className="btn-primary w-full !py-3"
              >
                {busy
                  ? 'Sending…'
                  : cooldown > 0
                    ? `Send sign-in code again in ${cooldown}s`
                    : 'Send sign-in code'}
              </button>
            </form>
          ) : (
            <form onSubmit={onVerifyCode} noValidate className="space-y-4">
              <div>
                <label htmlFor="adm-otp" className="label">Verification code</label>
                <input
                  id="adm-otp"
                  className="input text-center font-display text-lg tracking-[0.4em]"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={OTP_MAX_LENGTH}
                  pattern={`\\d{${OTP_MIN_LENGTH},${OTP_MAX_LENGTH}}`}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, OTP_MAX_LENGTH))}
                  required
                  autoFocus
                />
              </div>

              <button
                type="submit"
                disabled={busy || otp.length < OTP_MIN_LENGTH || otp.length > OTP_MAX_LENGTH}
                className="btn-primary w-full !py-3"
              >
                {busy ? 'Verifying…' : 'Verify & enter dashboard'}
              </button>

              <button
                type="button"
                onClick={onResendCode}
                disabled={busy || cooldown > 0}
                aria-live="polite"
                className="btn-ghost w-full"
              >
                {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
              </button>

              <button type="button" onClick={() => { setStep('identifier'); setOtp(''); setError(''); }} className="btn-ghost w-full">
                Use a different email
              </button>
            </form>
          )}

          <div className="mt-6 flex items-start gap-2 rounded-lg bg-navy-50 px-3.5 py-3 text-xs text-navy-500">
            <Lock size={13} className="mt-0.5 shrink-0 text-navy-500" aria-hidden />
            Admin roles are assigned in the database only — signing in with a personal account will
            not grant access.
          </div>
        </motion.div>
      </div>
    </>
  );
}
