import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { BrandLogo } from '@/components/BrandLogo';
import { WhatsAppLink } from '@/components/whatsapp/WhatsAppLink';
import { useAuth } from '@/context/AuthContext';
import { useOptionalBusiness } from '@/context/SettingsContext';
import { cn, normaliseIndianMobile } from '@/lib/utils';
import { passwordSchema } from '@/lib/validation';
import { SITE } from '@/lib/constants';
import type { NotificationPref } from '@/types';

const INPUT = 'mt-1.5 min-h-11 w-full rounded-xl border border-[#202124]/15 bg-white px-3.5 py-2.5 text-sm text-[#202124] outline-none transition placeholder:text-[#202124]/35 focus:border-[#B88A3B] focus:ring-2 focus:ring-[#B88A3B]/20';
const LABEL = 'block text-xs font-semibold text-[#202124]';

type Step = 1 | 2 | 3;

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
  const secs = (seconds % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function Register() {
  const { user, loading, startCustomerRegistration, resendCustomerRegistrationOtp, completeCustomerRegistration, cancelCustomerRegistration } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const business = useOptionalBusiness();
  const from = (location.state as { from?: string } | null)?.from ?? '/account';

  const [step, setStep] = useState<Step>(1);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [notificationPref, setNotificationPref] = useState<NotificationPref>('email');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [resendAt, setResendAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!loading && user) navigate(from.startsWith('/admin') ? '/account' : from, { replace: true });
  }, [user, loading, from, navigate]);

  const applyOtpTiming = (result: { expiresAt?: string; serverNow?: string; resendAfterSeconds?: number; retryAfterSeconds?: number }) => {
    const serverTime = result.serverNow ? Date.parse(result.serverNow) : NaN;
    const expiryTime = result.expiresAt ? Date.parse(result.expiresAt) : NaN;
    const clientNow = Date.now();
    setNow(clientNow);
    if (Number.isFinite(serverTime) && Number.isFinite(expiryTime)) {
      setExpiresAt(clientNow + Math.max(0, expiryTime - serverTime));
    }
    const cooldown = result.resendAfterSeconds ?? result.retryAfterSeconds;
    if (typeof cooldown === 'number' && Number.isFinite(cooldown) && cooldown >= 0) {
      setResendAt(clientNow + cooldown * 1000);
    }
  };

  const validateStepOne = () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return false;
    }
    setEmail(cleanEmail);
    setError('');
    setStep(2);
    return true;
  };

  const onContinue = (event: FormEvent) => {
    event.preventDefault();
    validateStepOne();
  };

  const onSendCode = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');

    const cleanName = fullName.trim();
    const normalizedPhone = normaliseIndianMobile(phone);
    if (cleanName.length < 2) return setError('Please enter your full name.');
    if (!normalizedPhone) return setError('Enter a valid 10-digit Indian mobile number.');
    const parsedPassword = passwordSchema.safeParse({ password, confirm: confirmPassword });
    if (!parsedPassword.success) {
      return setError(parsedPassword.error.issues[0]?.message ?? 'Choose a valid password.');
    }
    if (!acceptedTerms) return setError('Please accept the Terms & Conditions.');

    setSubmitting(true);
    try {
      const result = await startCustomerRegistration({
        fullName: cleanName,
        email,
        phone: normalizedPhone,
        password,
        notificationPref,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      applyOtpTiming(result);
      setStep(3);
      setNotice(result.rateLimited
        ? 'A verification code was recently sent. Use the existing code or resend when the cooldown ends.'
        : `We sent a 6-digit verification code to ${email}.`);
    } catch {
      setError('Could not send the verification code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const onResendCode = async () => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const result = await resendCustomerRegistrationOtp(email);
      if (result.error) {
        setError(result.error);
        applyOtpTiming(result);
        return;
      }
      applyOtpTiming(result);
      setNotice(result.rateLimited
        ? 'Please wait until the resend cooldown ends before requesting another code.'
        : `A new verification code was sent to ${email}.`);
    } catch {
      setError('Could not resend the code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const onVerify = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit verification code.');

    setSubmitting(true);
    try {
      const result = await completeCustomerRegistration({ email, token: code });
      if (result.error) {
        setError(result.error);
        return;
      }
      navigate(from.startsWith('/admin') ? '/account' : from, { replace: true });
    } catch {
      setError('Verification failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const goBackToEmail = () => {
    cancelCustomerRegistration();
    setStep(1);
    setCode('');
    setError('');
    setNotice('');
    setExpiresAt(null);
    setResendAt(null);
  };

  const expirySeconds = expiresAt === null ? null : Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const cooldownSeconds = resendAt === null ? 0 : Math.max(0, Math.ceil((resendAt - now) / 1000));

  return (
    <>
      <Seo title="Create account" description="Create your Riddhi Tour & Travels account with secure email verification." path="/register" noindex />
      <main className="flex min-h-[100dvh] items-center justify-center bg-white px-3 py-4 sm:px-5 lg:px-8">
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mx-auto grid w-full max-w-[1080px] overflow-hidden rounded-[26px] border border-[#202124]/10 bg-white shadow-[0_24px_70px_rgba(32,33,36,0.14)] lg:grid-cols-[320px_minmax(0,1fr)]"
        >
          <aside className="relative flex flex-col justify-between overflow-hidden bg-[#202124] px-6 py-5 text-white sm:px-8 sm:py-7 lg:min-h-[650px] lg:px-8 lg:py-9">
            <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-20 h-64 w-64 rounded-full border border-[#B88A3B]/25" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -left-20 h-64 w-64 rounded-full border border-[#B88A3B]/20" />
            <Link to="/" aria-label="Riddhi Tour & Travels home" className="relative z-10 inline-flex w-fit items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B88A3B]">
              <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5">
                <BrandLogo size="lg" tone="light" className="h-10 max-w-none object-contain" alt="Riddhi Tour & Travels" />
              </span>
              <span>
                <span className="block font-display text-base font-bold tracking-tight sm:text-lg">Riddhi <span className="text-[#B88A3B]">Tour &amp; Travels</span></span>
                <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.16em] text-white/65">New Ranip · Ahmedabad</span>
              </span>
            </Link>

            <div className="relative z-10 my-5 hidden lg:block">
              <div className="mb-5 h-1 w-12 rounded-full bg-[#B88A3B]" />
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B88A3B]">Your journey starts here</p>
              <h2 className="mt-4 font-display text-4xl font-semibold leading-tight tracking-tight">Travel more.<br />Experience more.<br /><span className="text-[#B88A3B]">Worry less.</span></h2>
              <p className="mt-5 max-w-[230px] text-sm leading-7 text-white/65">Create your account to manage your travel bookings with ease.</p>
              <div className="mt-8 space-y-4">
                {['Simple account management', 'Manage your travel bookings', 'Secure email verification'].map((item) => (
                  <div key={item} className="flex items-center gap-3">
                    <Check size={16} className="shrink-0 text-[#B88A3B]" aria-hidden />
                    <span className="text-xs font-medium text-white/80">{item}</span>
                  </div>
                ))}
              </div>
            </div>
            <p className="relative z-10 mt-3 text-xs leading-relaxed text-white/65 lg:hidden">Your journey begins with Riddhi Tour &amp; Travels.</p>
            <div className="relative z-10 mt-5 hidden border-t border-white/10 pt-5 lg:block">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">{SITE.name}</p>
              <p className="mt-1 text-xs text-white/60">New Ranip · Ahmedabad</p>
            </div>
          </aside>

          <section className="flex min-w-0 items-center px-5 py-6 sm:px-9 sm:py-8 lg:px-12">
            <div className="mx-auto w-full max-w-[570px]">
              <div className="mb-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#B88A3B]">Create your account · Step {step} of 3</p>
                <div className="mt-3 flex gap-2" aria-label={`Registration step ${step} of 3`}>
                  {[1, 2, 3].map((item) => (
                    <span key={item} className={cn('h-1 flex-1 rounded-full', item <= step ? 'bg-[#B88A3B]' : 'bg-[#202124]/10')} />
                  ))}
                </div>
                <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-[#202124] sm:text-3xl">
                  {step === 1 ? 'Start with your email' : step === 2 ? 'Your account details' : 'Verify your email'}
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed text-[#202124]/60 sm:text-sm">
                  {step === 1 ? 'We’ll use your email to secure your account.' : step === 2 ? 'Add your details and choose a secure password.' : `Enter the code sent to ${email}.`}
                </p>
              </div>

              {error && <div role="alert" className="mb-4 rounded-xl border border-[#B88A3B]/50 bg-[#B88A3B]/10 px-4 py-3 text-xs leading-relaxed text-[#202124]">{error}</div>}
              {notice && <div role="status" className="mb-4 rounded-xl border border-[#202124]/15 bg-[#202124]/5 px-4 py-3 text-xs leading-relaxed text-[#202124]">{notice}</div>}

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={step}
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -14 }}
                  transition={{ duration: 0.2 }}
                >
                  {step === 1 && (
                    <form onSubmit={onContinue} noValidate className="space-y-4">
                      <div>
                        <label htmlFor="register-email" className={LABEL}>Email address</label>
                        <input id="register-email" type="email" className={INPUT} autoComplete="email" placeholder="you@example.com" maxLength={254} value={email} onChange={(event) => { setEmail(event.target.value); setError(''); }} required />
                      </div>
                      <button type="submit" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B88A3B] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#202124] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B88A3B] focus-visible:ring-offset-2">
                        Continue <ArrowRight size={16} aria-hidden />
                      </button>
                    </form>
                  )}

                  {step === 2 && (
                    <form onSubmit={onSendCode} noValidate className="space-y-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor="register-name" className={LABEL}>Full name</label>
                          <input id="register-name" className={INPUT} autoComplete="name" maxLength={120} value={fullName} onChange={(event) => { setFullName(event.target.value); setError(''); }} required />
                        </div>
                        <div>
                          <label htmlFor="register-phone" className={LABEL}>Mobile number</label>
                          <div className="flex gap-2">
                            <span className="mt-1.5 flex min-h-11 items-center rounded-xl border border-[#202124]/15 bg-[#202124]/5 px-3 text-sm font-semibold text-[#202124]">+91</span>
                            <input id="register-phone" className={INPUT} inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" maxLength={16} value={phone} onChange={(event) => { setPhone(event.target.value); setError(''); }} required />
                          </div>
                        </div>
                        <div>
                          <label htmlFor="register-password" className={LABEL}>Password</label>
                          <input id="register-password" type="password" className={INPUT} autoComplete="new-password" minLength={8} maxLength={72} value={password} onChange={(event) => { setPassword(event.target.value); setError(''); }} required />
                        </div>
                        <div>
                          <label htmlFor="register-confirm-password" className={LABEL}>Confirm password</label>
                          <input id="register-confirm-password" type="password" className={INPUT} autoComplete="new-password" minLength={8} maxLength={72} value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setError(''); }} required />
                        </div>
                      </div>
                      <fieldset>
                        <legend className={LABEL}>Notification preference</legend>
                        <div className="mt-1.5 grid grid-cols-3 gap-2">
                          {([['email', 'Email'], ['sms', 'SMS'], ['both', 'Both']] as const).map(([value, label]) => (
                            <button key={value} type="button" aria-pressed={notificationPref === value} onClick={() => setNotificationPref(value)} className={cn('min-h-9 rounded-lg border px-2 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B88A3B]', notificationPref === value ? 'border-[#B88A3B] bg-[#B88A3B]/10 text-[#202124]' : 'border-[#202124]/15 text-[#202124]/65')}>
                              {label}
                            </button>
                          ))}
                        </div>
                      </fieldset>
                      <label className="flex cursor-pointer items-start gap-2 text-[11px] leading-relaxed text-[#202124]/70">
                        <input type="checkbox" checked={acceptedTerms} onChange={(event) => { setAcceptedTerms(event.target.checked); setError(''); }} className="mt-0.5 h-4 w-4 shrink-0 accent-[#B88A3B]" required />
                        <span>I agree to the <Link to="/terms-and-conditions" className="font-semibold text-[#B88A3B] underline">Terms &amp; Conditions</Link> and <Link to="/privacy-policy" className="font-semibold text-[#B88A3B] underline">Privacy Policy</Link>.</span>
                      </label>
                      <button type="submit" disabled={submitting} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B88A3B] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#202124] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B88A3B] focus-visible:ring-offset-2">
                        {submitting ? 'Sending code…' : <>Send OTP <ArrowRight size={16} aria-hidden /></>}
                      </button>
                      <button type="button" onClick={goBackToEmail} className="flex w-full items-center justify-center gap-1.5 py-1 text-xs font-semibold text-[#202124]/60 hover:text-[#202124]">
                        <ArrowLeft size={14} aria-hidden /> Change email
                      </button>
                    </form>
                  )}

                  {step === 3 && (
                    <form onSubmit={onVerify} noValidate className="space-y-4">
                      <div>
                        <label htmlFor="register-otp" className={LABEL}>Six-digit verification code</label>
                        <input id="register-otp" className={cn(INPUT, 'text-center font-display text-lg tracking-[0.35em]')} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => { setCode(event.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }} placeholder="••••••" aria-describedby="otp-timer" required />
                        <p id="otp-timer" className="mt-2 text-xs text-[#202124]/60" aria-live="polite">
                          {expirySeconds === null ? 'The server will validate the code expiration.' : expirySeconds > 0 ? `Code expires in ${formatTime(expirySeconds)}.` : 'This code may have expired. Request a new one.'}
                        </p>
                      </div>
                      <button type="submit" disabled={submitting || code.length !== 6} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B88A3B] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#202124] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B88A3B] focus-visible:ring-offset-2">
                        {submitting ? 'Verifying…' : <>Verify &amp; Create Account <ArrowRight size={16} aria-hidden /></>}
                      </button>
                      <div className="flex items-center justify-between gap-3">
                        <button type="button" onClick={onResendCode} disabled={submitting || cooldownSeconds > 0} className="text-xs font-semibold text-[#B88A3B] underline disabled:cursor-not-allowed disabled:text-[#202124]/40 disabled:no-underline">
                          {cooldownSeconds > 0 ? `Resend code in ${formatTime(cooldownSeconds)}` : 'Resend OTP'}
                        </button>
                        <button type="button" onClick={() => { setStep(2); setError(''); setNotice(''); }} className="text-xs font-semibold text-[#202124]/60 hover:text-[#202124]">Back</button>
                      </div>
                    </form>
                  )}
                </motion.div>
              </AnimatePresence>

              <div className="mt-5 flex flex-col items-center justify-between gap-3 border-t border-[#202124]/10 pt-4 text-center sm:flex-row sm:text-left">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold text-[#202124]/60"><ShieldCheck size={14} className="text-[#B88A3B]" aria-hidden /> Secure email verification</p>
                <p className="text-[11px] text-[#202124]/60">Need help? <WhatsAppLink message="Hello, I need help registering with Riddhi Travels." number={business?.whatsapp} showIcon={false} className="font-semibold text-[#B88A3B] hover:underline">Chat with us</WhatsAppLink></p>
              </div>
              <p className="mt-4 text-center text-xs text-[#202124]/60">Already registered? <Link to="/login" className="font-semibold text-[#B88A3B] hover:underline">Sign in</Link></p>
            </div>
          </section>
        </motion.section>
      </main>
    </>
  );
}
