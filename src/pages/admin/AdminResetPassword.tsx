import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck, Mail, KeyRound, ArrowRight } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { BrandLogo } from '@/components/BrandLogo';
import { Alert } from '@/components/ui';
import { SITE } from '@/lib/constants';
import { passwordSchema } from '@/lib/validation';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';

/** Supabase recovery page: request a reset link, then set a new password. */
export default function AdminResetPassword() {
  const { sendPasswordReset, signOut } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      // Supabase implicit recovery puts type/tokens in the URL fragment, not
      // the query string. detectSessionInUrl consumes the tokens; we only read
      // the non-sensitive type flag here.
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const recoveryIntent =
        params.get('type') === 'recovery' ||
        hash.get('type') === 'recovery' ||
        hash.has('access_token');
      const { data } = await supabase.auth.getUser();
      const isRecovery = recoveryIntent && Boolean(data.user);
      if (!mounted) return;
      setRecoveryMode(isRecovery);
      setCheckingSession(false);
    })();
    return () => { mounted = false; };
  }, [params]);

  const onRequestReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await sendPasswordReset(email.trim());
      if (result.error) {
        setError(result.error);
        return;
      }
      setSent(true);
    } finally {
      setBusy(false);
    }
  };

  const onUpdatePassword = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = passwordSchema.safeParse({ password, confirm: confirmPassword });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Choose a valid password.');
      return;
    }

    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError('Could not update the password. Request a new reset link and try again.');
        return;
      }
      await signOut();
      navigate('/admin/login', { replace: true, state: { passwordUpdated: true } });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Seo title="Reset admin password" description="Reset an administrator password for Riddhi Tour & Travels." path="/admin/reset-password" noindex />

      <div className="flex min-h-screen items-center justify-center bg-navy-950 px-5 py-12">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="w-full max-w-md rounded-3xl border border-navy-100 bg-white p-7 shadow-2xl sm:p-9"
        >
          <Link to="/admin/login" className="mb-6 inline-flex items-center gap-2 text-sm text-navy-500 hover:text-navy-800">
            ← Back to admin sign in
          </Link>

          <div className="mb-5 flex items-center gap-3">
            <BrandLogo size="lg" tone="light" alt={SITE.name} />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-navy-700">
              <ShieldCheck size={12} aria-hidden /> Password recovery
            </span>
          </div>

          <h1 className="mb-1 font-display text-2xl font-semibold text-navy-950">
            {recoveryMode ? 'Choose a new password' : 'Reset admin password'}
          </h1>
          <p className="mb-6 text-sm text-navy-600">
            {recoveryMode
              ? 'Your reset link was verified by Supabase Auth.'
              : 'We will send a secure reset link through Supabase Auth.'}
          </p>

          {error && (
            <div className="mb-4">
              <Alert type="error">{error}</Alert>
            </div>
          )}

          {checkingSession ? (
            <p className="text-sm text-navy-500">Checking your reset link…</p>
          ) : recoveryMode ? (
            <form onSubmit={onUpdatePassword} noValidate className="space-y-4">
              <div>
                <label htmlFor="reset-new" className="label">New password</label>
                <input
                  id="reset-new"
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="reset-confirm" className="label">Confirm password</label>
                <input
                  id="reset-confirm"
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
              <button type="submit" disabled={busy} className="btn-primary w-full !py-3">
                {busy ? 'Saving…' : 'Set new password'}
              </button>
            </form>
          ) : sent ? (
            <div className="space-y-4">
              <Alert type="success">
                If that account exists, a reset link has been sent. Check the inbox and follow the link.
              </Alert>
              <Link to="/admin/login" className="btn-ghost w-full">Return to sign in</Link>
            </div>
          ) : (
            <form onSubmit={onRequestReset} noValidate className="space-y-4">
              <div>
                <label htmlFor="reset-email" className="label">Admin email</label>
                <input
                  id="reset-email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <button type="submit" disabled={busy || !email} className="btn-primary w-full !py-3">
                {busy ? 'Sending…' : (<>Send reset link <ArrowRight size={16} aria-hidden /></>)}
              </button>
              <p className="flex items-start gap-2 rounded-lg bg-navy-50 px-3.5 py-3 text-xs text-navy-500">
                <Mail size={13} className="mt-0.5 shrink-0" aria-hidden />
                Reset links are issued only for existing Supabase Auth accounts.
              </p>
            </form>
          )}

          {recoveryMode && (
            <p className="mt-4 flex items-start gap-2 rounded-lg bg-navy-50 px-3.5 py-3 text-xs text-navy-500">
              <KeyRound size={13} className="mt-0.5 shrink-0" aria-hidden />
              After saving, sign in again with the new password.
            </p>
          )}
        </motion.div>
      </div>
    </>
  );
}
