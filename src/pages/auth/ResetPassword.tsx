import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, LockKeyhole, ShieldCheck } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Alert } from '@/components/ui';
import { BrandLogo } from '@/components/BrandLogo';
import { useAuth } from '@/context/AuthContext';
import { SITE } from '@/lib/constants';
import { passwordSchema } from '@/lib/validation';
import { TRAVEL_IMAGE_BACKGROUND } from '@/lib/imageFallbacks';

/**
 * Recovery-link landing page. Supabase Auth verifies the emailed link and
 * establishes a session (detectSessionInUrl); this screen then lets the user
 * choose a new password through the real updateUser() call. Without a session
 * it points back to /forgot-password instead of pretending a reset happened.
 */
export default function ResetPassword() {
  const { user, loading, setPassword, signOut } = useAuth();
  const navigate = useNavigate();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sessionChecked, setSessionChecked] = useState(false);

  // Give the URL-hash session a moment to materialise before deciding.
  useEffect(() => {
    if (loading) return;
    const id = window.setTimeout(() => setSessionChecked(true), 400);
    return () => window.clearTimeout(id);
  }, [loading]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');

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
      setNotice('Password updated. Taking you to your account…');
      window.setTimeout(() => navigate('/account', { replace: true }), 900);
    } catch {
      setError('Could not save your password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Seo
        title="Set a new password"
        description="Choose a new password for your Riddhi Tour & Travels account."
        path="/reset-password"
        noindex
      />

      <div className="grid min-h-screen lg:grid-cols-2">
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
                One strong password, verified end to end.
              </h2>
              <ul className="mt-6 space-y-3 text-sm text-navy-200">
                <li className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> Stored only inside Supabase Auth
                </li>
                <li className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> Single-use recovery links
                </li>
                <li className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> Old sessions can be signed out
                </li>
              </ul>
            </div>
            <p className="text-xs text-navy-500">Protected by Supabase Auth and Row Level Security.</p>
          </div>
        </div>

        <div className="flex items-center justify-center px-5 py-12 sm:px-10">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="w-full max-w-md"
          >
            <Link to="/login" className="mb-8 inline-flex items-center gap-2 lg:hidden">
              <BrandLogo size="md" tone="light" className="h-9" alt={SITE.name} />
              <span className="font-display font-semibold text-navy-950">Riddhi Travels</span>
            </Link>

            <Link to="/login" className="mb-6 inline-flex items-center gap-1.5 text-sm text-navy-500 hover:text-navy-800">
              <ArrowLeft size={15} aria-hidden /> Back to sign in
            </Link>

            <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-950 text-gold-400">
              <LockKeyhole size={24} aria-hidden />
            </span>

            {loading || !sessionChecked ? (
              <>
                <h1 className="mb-1 font-display text-3xl font-semibold text-navy-950">Checking your link…</h1>
                <p className="mb-7 text-sm text-navy-600">Verifying your password reset request.</p>
                <div className="rounded-xl border border-navy-100 bg-navy-50 px-4 py-3 text-sm text-navy-600">
                  One moment while we confirm your reset link.
                </div>
              </>
            ) : user ? (
              <>
                <p className="section-eyebrow mb-2">Link verified</p>
                <h1 className="mb-1 font-display text-3xl font-semibold text-navy-950">Choose a new password</h1>
                <p className="mb-7 text-sm text-navy-600">
                  Your reset link is valid. Pick a password of at least 8 characters.
                </p>

                {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
                {notice && <div className="mb-4"><Alert type="success">{notice}</Alert></div>}

                <form onSubmit={onSubmit} noValidate className="space-y-4">
                  <div>
                    <label htmlFor="reset-password" className="label">New password</label>
                    <input
                      id="reset-password"
                      type="password"
                      className="input"
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={72}
                      value={newPassword}
                      onChange={(e) => { setNewPassword(e.target.value); setError(''); }}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="reset-confirm" className="label">Confirm password</label>
                    <input
                      id="reset-confirm"
                      type="password"
                      className="input"
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={72}
                      value={confirmPassword}
                      onChange={(e) => { setConfirmPassword(e.target.value); setError(''); }}
                      required
                    />
                  </div>
                  <button type="submit" disabled={submitting} className="btn-primary w-full !py-3">
                    {submitting ? 'Saving…' : (<>Save password <ArrowRight size={16} aria-hidden /></>)}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={async () => { await signOut(); navigate('/login', { replace: true }); }}
                  className="mt-4 w-full text-center text-sm font-semibold text-navy-500 hover:text-navy-800"
                >
                  Cancel and sign out
                </button>
              </>
            ) : (
              <>
                <p className="section-eyebrow mb-2">Link expired</p>
                <h1 className="mb-1 font-display text-3xl font-semibold text-navy-950">This reset link is no longer valid</h1>
                <p className="mb-7 text-sm text-navy-600">
                  Reset links are single-use and expire quickly. Request a fresh code and we&apos;ll
                  get you back in.
                </p>
                <Link to="/forgot-password" className="btn-primary w-full !py-3">
                  Request a new code
                </Link>
                <p className="mt-6 text-center text-sm text-navy-600">
                  Remembered it?{' '}
                  <Link to="/login" className="font-semibold text-gold-700 hover:underline">
                    Back to sign in
                  </Link>
                </p>
              </>
            )}
          </motion.div>
        </div>
      </div>
    </>
  );
}
