import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, KeyRound } from 'lucide-react';
import AuthShell, { AUTH_INPUT_CLASS, AUTH_LABEL_CLASS, AUTH_LINK_CLASS, AUTH_PRIMARY_BUTTON_CLASS } from '@/pages/auth/AuthShell';
import { useAuth } from '@/context/AuthContext';
import { emailSchema } from '@/lib/validation';

const RECOVERY_NOTICE =
  'If an account exists for this email, we sent a recovery code. Check your inbox and spam folder.';

export default function ForgotPassword() {
  const { sendCustomerRecoveryOtp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as { from?: string; notice?: string } | null) ?? {};
  const from = state.from ?? '/account';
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
          passwordReset: true,
          from,
          originalFrom: from,
          notice: RECOVERY_NOTICE,
        },
      });
    } catch {
      setError('Could not send a recovery code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      seoTitle="Forgot password"
      seoDescription="Request a secure code to reset your Riddhi Tour & Travels password."
      path="/forgot-password"
      eyebrow="Account recovery"
      heading="Forgot your password?"
      intro="Enter your email and we’ll send a secure recovery code."
      error={error}
      info={state.notice}
      footer={(
        <p className="text-sm text-[#202124]/60">
          Remembered it? <Link to="/login" className={AUTH_LINK_CLASS}>Back to sign in</Link>
        </p>
      )}
    >
      <Link to="/login" className="mb-6 inline-flex items-center gap-1.5 text-sm text-[#202124]/60 hover:text-[#202124]">
        <ArrowLeft size={15} aria-hidden /> Back to sign in
      </Link>
      <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#202124] text-[#B88A3B]">
        <KeyRound size={23} aria-hidden />
      </span>
      <form onSubmit={onSubmit} noValidate>
        <label htmlFor="forgot-email" className={AUTH_LABEL_CLASS}>Email address</label>
        <input
          id="forgot-email"
          type="email"
          className={AUTH_INPUT_CLASS}
          autoComplete="email"
          placeholder="you@example.com"
          maxLength={254}
          value={email}
          onChange={(event) => { setEmail(event.target.value); setError(''); }}
          required
        />
        <button type="submit" disabled={!email.trim() || submitting} className={`${AUTH_PRIMARY_BUTTON_CLASS} mt-5`}>
          {submitting ? 'Sending code…' : <>Send recovery code <ArrowRight size={16} aria-hidden /></>}
        </button>
      </form>
    </AuthShell>
  );
}
