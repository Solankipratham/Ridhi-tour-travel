import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, ShieldCheck, Check } from 'lucide-react';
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
import type { NotificationPref } from '@/types';

/**
 * Registration creates a real Supabase Auth user only after the email OTP is
 * requested, and profile details are seeded from trusted auth metadata. The
 * profile is never marked verified until Supabase verifies the OTP.
 */
export default function Register() {
  const { sendRegistrationOtp, accountIdentityExists, user, loading } = useAuth();
  const business = useOptionalBusiness();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/account';

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pref, setPref] = useState<NotificationPref>('email');
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');
  const [existingAccount, setExistingAccount] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) navigate(from, { replace: true });
  }, [user, loading, from, navigate]);

  const clearMessages = () => {
    setError('');
    setExistingAccount(false);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearMessages();

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const e164 = normaliseIndianMobile(phone);

    if (cleanName.length < 2) return setError('Please enter your full name.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) return setError('Please enter a valid email address.');
    if (!e164) return setError('Please enter a valid Indian mobile number.');
    const parsed = passwordSchema.safeParse({ password, confirm: confirmPassword });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Choose a valid password.');
      return;
    }
    if (!accepted) return setError('Please accept the Terms & Conditions.');

    setSubmitting(true);
    try {
      const { exists, error: lookupError } = await accountIdentityExists({ email: cleanEmail, phone: e164 });
      if (lookupError) {
        setError(lookupError);
        return;
      }
      if (exists) {
        setExistingAccount(true);
        setError('An account already exists with this email or mobile number. Please sign in.');
        return;
      }

      const result = await sendRegistrationOtp({
        fullName: cleanName,
        email: cleanEmail,
        phone: e164,
        password,
        notificationPref: pref,
      });
      if (result.error) {
        if (result.error.startsWith('An account already exists')) setExistingAccount(true);
        setError(result.error);
        return;
      }

      // Profile details are saved after OTP verification (session required).
      navigate('/verify-otp', {
        state: {
          method: 'email',
          identifier: cleanEmail,
          from,
          registration: true,
          pendingProfile: { fullName: cleanName, notificationPref: pref },
          ...(result.rateLimited
            ? { notice: 'Please wait for the resend timer, then request your verification code.' }
            : {}),
        },
      });
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const phoneValid = normaliseIndianMobile(phone) !== null;
  const emailValid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());

  return (
    <>
      <Seo
        title="Create account"
        description="Create your Riddhi Tour & Travels account with a verified email and mobile number."
        path="/register"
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
                One account for every journey you take with us.
              </h2>
              <ul className="mt-6 space-y-3 text-sm text-navy-200">
                {[
                  'Track bookings and payment status live',
                  'See trips, vehicles and travel history',
                  'Upload a photo and manage your profile',
                  'Verify your email with a secure one-time code',
                ].map((f) => (
                  <li key={f} className="flex items-center gap-2.5">
                    <Check size={16} className="text-gold-400" aria-hidden /> {f}
                  </li>
                ))}
              </ul>
            </div>
            <p className="text-xs text-navy-500">
              Questions?{' '}
              <WhatsAppLink
                message="Hello, I have a question about creating an account."
                number={business?.whatsapp}
                className="text-gold-400 underline"
              >
                Chat with us
              </WhatsAppLink>
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center px-5 py-12 sm:px-10">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }} className="w-full max-w-md">
            <Link to="/" className="mb-8 inline-flex items-center gap-2 lg:hidden">
              <BrandLogo size="md" tone="light" className="h-9" alt={SITE.name} />
              <span className="font-display font-semibold text-navy-950">Riddhi Travels</span>
            </Link>

            <p className="section-eyebrow mb-2">Get started</p>
            <h1 className="mb-1 font-display text-3xl font-semibold text-navy-950">Create your account</h1>
            <p className="mb-7 text-sm text-navy-600">
              Choose a password, then confirm your email with the one-time code we send.
            </p>

            {error && (
              <div className="mb-4 space-y-3">
                <Alert type="error">{error}</Alert>
                {existingAccount && (
                  <Link to="/login" state={{ from }} className="btn-outline w-full">
                    Go to sign in
                  </Link>
                )}
              </div>
            )}

            <form onSubmit={onSubmit} noValidate className="space-y-4">
              <div>
                <label htmlFor="reg-name" className="label">Full name *</label>
                <input
                  id="reg-name"
                  className="input"
                  autoComplete="name"
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => { setFullName(e.target.value); clearMessages(); }}
                  required
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="label">Email address *</label>
                <input
                  id="reg-email"
                  type="email"
                  className="input"
                  autoComplete="email"
                  placeholder="you@example.com"
                  maxLength={254}
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); clearMessages(); }}
                  required
                />
                {email.length > 0 && !emailValid && (
                  <p className="mt-1.5 text-xs text-red-600">Enter a valid email address.</p>
                )}
              </div>

              <div>
                <label htmlFor="reg-phone" className="label">Mobile number *</label>
                <div className="flex items-stretch gap-2">
                  <span className="flex items-center rounded-lg border border-navy-200 bg-navy-50 px-3 text-sm font-semibold text-navy-600">🇮🇳 +91</span>
                  <input
                    id="reg-phone"
                    className="input"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="98765 43210"
                    maxLength={16}
                    value={phone}
                    onChange={(e) => { setPhone(e.target.value); clearMessages(); }}
                    required
                  />
                </div>
                {phone.length > 0 && !phoneValid && (
                  <p className="mt-1.5 text-xs text-red-600">Enter a valid 10-digit Indian mobile number.</p>
                )}
              </div>

              <div>
                <label htmlFor="reg-password" className="label">Password *</label>
                <input
                  id="reg-password"
                  type="password"
                  className="input"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); clearMessages(); }}
                  required
                />
                <p className="mt-1.5 text-xs text-navy-500">Use at least 8 characters. Your password is stored securely by Supabase Auth.</p>
              </div>

              <div>
                <label htmlFor="reg-confirm-password" className="label">Confirm password *</label>
                <input
                  id="reg-confirm-password"
                  type="password"
                  className="input"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  value={confirmPassword}
                  onChange={(e) => { setConfirmPassword(e.target.value); clearMessages(); }}
                  required
                />
                {confirmPassword.length > 0 && password !== confirmPassword && (
                  <p className="mt-1.5 text-xs text-red-600">Passwords do not match.</p>
                )}
              </div>

              <fieldset>
                <legend className="label">Notification preference</legend>
                <div className="grid grid-cols-3 gap-2">
                  {([['sms', 'SMS'], ['email', 'Email'], ['both', 'Both']] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPref(key)}
                      aria-pressed={pref === key}
                      className={cn(
                        'rounded-lg border px-3 py-2.5 text-sm font-semibold transition-all',
                        pref === key ? 'border-gold-500 bg-gold-50 text-navy-950' : 'border-navy-200 bg-white text-navy-600 hover:border-navy-300',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-navy-500">Booking updates go only to verified contacts.</p>
              </fieldset>

              <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-navy-600">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => { setAccepted(e.target.checked); clearMessages(); }}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-navy-300 accent-gold-500"
                  required
                />
                <span>
                  I agree to the{' '}
                  <Link to="/terms-and-conditions" className="font-semibold text-gold-700 underline">Terms &amp; Conditions</Link>{' '}
                  and{' '}
                  <Link to="/privacy-policy" className="font-semibold text-gold-700 underline">Privacy Policy</Link>.
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting || !phoneValid || !emailValid || password.length < 8 || password !== confirmPassword}
                className="btn-primary w-full !py-3"
              >
                {submitting ? 'Sending code…' : (<>Create account <ArrowRight size={16} aria-hidden /></>)}
              </button>
            </form>

            <div className="mt-5 flex items-center gap-2 text-xs text-navy-500">
              <ShieldCheck size={13} className="shrink-0" aria-hidden />
              Your account is created by Supabase only after the email code is requested.
            </div>

            <p className="mt-6 text-center text-sm text-navy-600">
              Already have an account?{' '}
              <Link to="/login" state={{ from }} className="font-semibold text-gold-700 hover:underline">Sign in</Link>
            </p>
            <p className="mt-3 text-center text-xs text-navy-500">{SITE.name}</p>
          </motion.div>
        </div>
      </div>
    </>
  );
}
