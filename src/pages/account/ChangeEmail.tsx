import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Mail, ShieldCheck, BadgeCheck, ArrowRight,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Alert } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { emailSchema } from '@/lib/validation';

/**
 * Dedicated change-email screen. Sends the real Supabase email_change OTP to
 * the NEW address and hands off to the existing secure double-confirmation
 * flow at /verify-otp (a second code goes to the old address).
 */
export default function ChangeEmail() {
  const { user, profile, linkEmail } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError('Enter a valid email address.');
      return;
    }
    if (parsed.data === (user?.email ?? '').toLowerCase()) {
      setError('That is already your current email address.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await linkEmail(parsed.data);
      if (result.error) {
        setError(result.error);
        return;
      }
      navigate('/verify-otp', {
        state: {
          method: 'email',
          identifier: parsed.data,
          linking: true,
          from: '/account/change-email',
          currentEmail: user?.email ?? '',
          notice: 'Enter the code sent to your new email address.',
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
        title="Change email address"
        description="Change the email address on your Riddhi Tour & Travels account."
        path="/account/change-email"
        noindex
      />

      <div className="mx-auto max-w-xl space-y-5">
        <Link
          to="/account/settings"
          className="inline-flex items-center gap-1.5 text-sm text-navy-500 hover:text-navy-800"
        >
          <ArrowLeft size={15} aria-hidden /> Back to settings
        </Link>

        <div className="rounded-2xl border border-navy-100 bg-white p-6 shadow-card sm:p-7">
          <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-navy-950 text-gold-400">
            <Mail size={20} aria-hidden />
          </span>

          <p className="section-eyebrow mb-2">Account security</p>
          <h1 className="mb-1 font-display text-2xl font-semibold text-navy-950">Change email address</h1>
          <p className="mb-5 text-sm text-navy-600">
            We&apos;ll send a 6-digit code to the new address to prove you control it. For safety,
            a second code is also sent to your current address before the change is final.
          </p>

          <div className="mb-5 rounded-xl border border-navy-100 bg-navy-50 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-navy-500">Current email</p>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm font-medium text-navy-900">
              {user?.email ?? 'Not set'}
              {profile?.email_verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                  <BadgeCheck size={12} aria-hidden /> Verified
                </span>
              )}
            </p>
          </div>

          {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}

          <form onSubmit={onSubmit} noValidate>
            <label htmlFor="new-email" className="label">New email address</label>
            <input
              id="new-email"
              type="email"
              className="input"
              autoComplete="email"
              placeholder="you@example.com"
              maxLength={254}
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(''); }}
              required
            />
            <button type="submit" disabled={!email.trim() || submitting} className="btn-primary mt-5 w-full !py-3">
              {submitting ? 'Sending code…' : (<>Send verification code <ArrowRight size={16} aria-hidden /></>)}
            </button>
          </form>

          <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-navy-500">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden />
            Your email is only replaced after both codes are verified. Sign-in and booking updates
            follow the new address from that moment on.
          </p>
        </div>
      </div>
    </>
  );
}
