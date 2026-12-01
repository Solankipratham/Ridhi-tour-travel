import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Alert } from '@/components/ui';
import { BrandLogo } from '@/components/BrandLogo';
import { useAuth } from '@/context/AuthContext';
import { SITE } from '@/lib/constants';
import { emailSchema } from '@/lib/validation';
import { TRAVEL_IMAGE_BACKGROUND } from '@/lib/imageFallbacks';

/**
 * Dedicated forgot-password screen. Requests a real Supabase recovery OTP and
 * hands off to the existing /verify-otp recovery flow — no fake reset and no
 * account-existence disclosure beyond the shared boolean-only RPC.
 */
export default function ForgotPassword() {
  const { sendCustomerRecoveryOtp, user, loading } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Already signed in? Nothing to reset.
  useEffect(() => {
    if (!loading && user) navigate('/account', { replace: true });
  }, [user, loading, navigate]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');

    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError('Enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await sendCustomerRecoveryOtp(parsed.data);
      if (result.error) {
        setError(result.error);
        return;
      }
      navigate('/verify-otp', {
        state: {
          method: 'email',
          identifier: parsed.data,
          from: '/account',
          originalFrom: '/account',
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

  return (
    <>
      <Seo
        title="Forgot password"
        description="Request a secure code to reset your Riddhi Tour & Travels password."
        path="/forgot-password"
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
                Reset your password with a one-time code.
              </h2>
              <ul className="mt-6 space-y-3 text-sm text-navy-200">
                <li className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> Code expires in minutes
                </li>
                <li className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> We never reveal who has an account
                </li>
                <li className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> Rate-limited for your safety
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
              <KeyRound size={24} aria-hidden />
            </span>

            <p className="section-eyebrow mb-2">Account recovery</p>
            <h1 className="mb-1 font-display text-3xl font-semibold text-navy-950">Forgot your password?</h1>
            <p className="mb-7 text-sm text-navy-600">
              Enter your email and we&apos;ll send a 6-digit recovery code. Use it to choose a new password.
            </p>

            {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
            {notice && <div className="mb-4"><Alert type="success">{notice}</Alert></div>}

            <form onSubmit={onSubmit} noValidate>
              <div>
                <label htmlFor="forgot-email" className="label">Email address</label>
                <input
                  id="forgot-email"
                  type="email"
                  className="input"
                  autoComplete="email"
                  placeholder="you@example.com"
                  maxLength={254}
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(''); }}
                  required
                />
              </div>
              <button type="submit" disabled={!email.trim() || submitting} className="btn-primary mt-5 w-full !py-3">
                {submitting ? 'Sending code…' : (<>Send recovery code <ArrowRight size={16} aria-hidden /></>)}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-navy-600">
              Remembered it?{' '}
              <Link to="/login" className="font-semibold text-gold-700 hover:underline">
                Back to sign in
              </Link>
            </p>

            <p className="mt-6 rounded-lg bg-navy-50 px-3 py-2.5 text-center text-xs text-navy-500">
              For your security we send the same response whether or not an account exists.
            </p>
          </motion.div>
        </div>
      </div>
    </>
  );
}
