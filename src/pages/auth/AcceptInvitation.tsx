import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, UserPlus, ShieldCheck } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Alert } from '@/components/ui';
import { BrandLogo } from '@/components/BrandLogo';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { recordUserActivity } from '@/lib/activity';
import { SITE } from '@/lib/constants';
import { passwordSchema } from '@/lib/validation';
import { TRAVEL_IMAGE_BACKGROUND } from '@/lib/imageFallbacks';

type Stage = 'checking' | 'set-password' | 'invalid' | 'done';

/**
 * Landing page for admin invitation links. Supabase Auth verifies the emailed
 * invite and establishes a session in the URL hash; the invitee then chooses a
 * password through the real updateUser() call. An expired/used link shows an
 * honest failure instead of a fake success.
 */
export default function AcceptInvitation() {
  const { loading, setPassword, signOut } = useAuth();
  const navigate = useNavigate();

  const [stage, setStage] = useState<Stage>('checking');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const acceptedRef = useRef(false);

  // Resolve the session handed over by the invite link (hash or query).
  useEffect(() => {
    if (loading) return;
    let cancelled = false;

    const resolve = async () => {
      // An explicit error in the URL means the link expired or was already used.
      const hash = window.location.hash;
      const search = window.location.search;
      const hasError =
        /[?&#]error=/.test(hash) || /[?&]error=/.test(search);
      if (hasError) {
        if (!cancelled) setStage('invalid');
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session?.user) setStage('set-password');
      else setStage('invalid');
    };

    // The implicit-flow session may land a tick after mount.
    const id = window.setTimeout(() => void resolve(), 400);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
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
      const result = await setPassword(parsed.data.password);
      if (result.error) {
        setError(result.error);
        return;
      }

      const { data } = await supabase.auth.getUser();
      if (data.user && !acceptedRef.current) {
        acceptedRef.current = true;
        void recordUserActivity({
          userId: data.user.id,
          eventType: 'invitation_accepted',
          title: 'Invitation accepted',
          description: 'Account created from an administrator invitation.',
        });
      }

      setStage('done');
      setNotice('All set! Taking you to your account…');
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
        title="Accept invitation"
        description="Accept your Riddhi Tour & Travels invitation and set a password."
        path="/accept-invitation"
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
                You&apos;ve been invited to join the team.
              </h2>
              <ul className="mt-6 space-y-3 text-sm text-navy-200">
                <li className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> Single-use invitation links
                </li>
                <li className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> Choose your own password
                </li>
                <li className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> Roles are assigned server-side only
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
            <Link to="/" className="mb-8 inline-flex items-center gap-2 lg:hidden">
              <BrandLogo size="md" tone="light" className="h-9" alt={SITE.name} />
              <span className="font-display font-semibold text-navy-950">Riddhi Travels</span>
            </Link>

            <Link to="/login" className="mb-6 inline-flex items-center gap-1.5 text-sm text-navy-500 hover:text-navy-800">
              <ArrowLeft size={15} aria-hidden /> Back to sign in
            </Link>

            <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-950 text-gold-400">
              <UserPlus size={24} aria-hidden />
            </span>

            {stage === 'checking' && (
              <>
                <h1 className="mb-1 font-display text-3xl font-semibold text-navy-950">Checking your invitation…</h1>
                <p className="mb-7 text-sm text-navy-600">Verifying your invitation link.</p>
                <div className="rounded-xl border border-navy-100 bg-navy-50 px-4 py-3 text-sm text-navy-600">
                  One moment while we confirm your invitation.
                </div>
              </>
            )}

            {stage === 'set-password' && (
              <>
                <p className="section-eyebrow mb-2">Invitation verified</p>
                <h1 className="mb-1 font-display text-3xl font-semibold text-navy-950">Set up your account</h1>
                <p className="mb-7 text-sm text-navy-600">
                  Choose a password of at least 8 characters. You can sign in with it right after.
                </p>

                {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
                {notice && <div className="mb-4"><Alert type="success">{notice}</Alert></div>}

                <form onSubmit={onSubmit} noValidate className="space-y-4">
                  <div>
                    <label htmlFor="invite-password" className="label">Choose a password</label>
                    <input
                      id="invite-password"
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
                    <label htmlFor="invite-confirm" className="label">Confirm password</label>
                    <input
                      id="invite-confirm"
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
                    {submitting ? 'Saving…' : (<>Accept invitation <ArrowRight size={16} aria-hidden /></>)}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={async () => { await signOut(); navigate('/login', { replace: true }); }}
                  className="mt-4 w-full text-center text-sm font-semibold text-navy-500 hover:text-navy-800"
                >
                  Not you? Sign out
                </button>
              </>
            )}

            {stage === 'done' && (
              <>
                <p className="section-eyebrow mb-2">Welcome aboard</p>
                <h1 className="mb-1 font-display text-3xl font-semibold text-navy-950">Invitation accepted</h1>
                <p className="mb-7 text-sm text-navy-600">{notice}</p>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                  Your account is ready.
                </div>
              </>
            )}

            {stage === 'invalid' && (
              <>
                <p className="section-eyebrow mb-2">Invitation</p>
                <h1 className="mb-1 font-display text-3xl font-semibold text-navy-950">
                  This invitation link is no longer valid
                </h1>
                <p className="mb-7 text-sm text-navy-600">
                  Invitation links are single-use and expire quickly. Ask the administrator to send
                  you a fresh invite, or sign in if you already have an account.
                </p>
                <Link to="/login" className="btn-primary w-full !py-3">
                  Go to sign in
                </Link>
                <p className="mt-6 text-center text-sm text-navy-600">
                  New to {SITE.shortName}?{' '}
                  <Link to="/register" className="font-semibold text-gold-700 hover:underline">
                    Create an account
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
