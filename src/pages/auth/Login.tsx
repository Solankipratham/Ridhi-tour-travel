import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import AuthShell, { AUTH_INPUT_CLASS, AUTH_LABEL_CLASS, AUTH_LINK_CLASS, AUTH_PRIMARY_BUTTON_CLASS } from '@/pages/auth/AuthShell';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import { SITE } from '@/lib/constants';

type Method = 'password' | 'email_code';

interface LoginLocationState {
  from?: string;
  passwordReset?: boolean;
  passwordUpdated?: boolean;
}

export default function Login() {
  const { user, role, loading, profileLoading, signInWithPassword, signInWithEmail } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LoginLocationState | null) ?? {};
  const from = state.from ?? '/account';

  const [method, setMethod] = useState<Method>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (loading || profileLoading || !user) return;
    navigate(from.startsWith('/admin') ? '/account' : from, { replace: true });
  }, [user, role, loading, profileLoading, from, navigate]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (method === 'password') {
        const result = await signInWithPassword(email, password);
        if (result.error) setError(result.error);
        return;
      }

      const result = await signInWithEmail(email);
      if (result.error) {
        setError(result.error);
        return;
      }
      navigate('/verify-otp', {
        state: { identifier: email.trim().toLowerCase(), method: 'email', flow: 'login', from },
      });
    } catch {
      setError(method === 'password' ? 'Sign in failed. Please try again.' : 'Could not send the verification email. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      seoTitle="Sign in"
      seoDescription="Sign in to Riddhi Tour & Travels with your email and password or a secure email code."
      path="/login"
      eyebrow="Your journey begins here."
      heading="Welcome Back"
      intro="Sign in to manage your bookings and travel experiences."
      error={error}
      info={state.passwordUpdated ? 'Your password has been updated. Sign in with your new password.' : undefined}
    >
      <div className="mb-6 grid grid-cols-2 gap-1.5 rounded-xl bg-[#202124]/5 p-1.5" role="tablist" aria-label="Login method">
        {([['password', 'Password', Lock], ['email_code', 'Email code', Mail]] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={method === key}
            onClick={() => { setMethod(key); setError(''); }}
            className={cn(
              'flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-all sm:text-sm',
              method === key ? 'bg-white text-[#202124] shadow-sm' : 'text-[#202124]/55 hover:text-[#202124]',
            )}
          >
            <Icon size={14} aria-hidden /> {label}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} noValidate>
        <div>
          <label htmlFor="login-email" className={AUTH_LABEL_CLASS}>Email address</label>
          <input
            id="login-email"
            type="email"
            className={AUTH_INPUT_CLASS}
            autoComplete="email"
            placeholder="you@example.com"
            maxLength={254}
            value={email}
            onChange={(event) => { setEmail(event.target.value); setError(''); }}
            required
          />
        </div>
        {method === 'password' && (
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label htmlFor="login-password" className={cn(AUTH_LABEL_CLASS, '!mb-0')}>Password</label>
              <Link to="/forgot-password" state={{ from }} className={cn(AUTH_LINK_CLASS, 'text-xs')}>Forgot password?</Link>
            </div>
            <input
              id="login-password"
              type="password"
              className={AUTH_INPUT_CLASS}
              autoComplete="current-password"
              minLength={8}
              maxLength={72}
              value={password}
              onChange={(event) => { setPassword(event.target.value); setError(''); }}
              required
            />
          </div>
        )}
        {method === 'email_code' && <p className="mt-3 text-xs leading-relaxed text-[#202124]/60">We’ll send a one-time verification code to your email address.</p>}
        <button type="submit" disabled={submitting} className={cn(AUTH_PRIMARY_BUTTON_CLASS, 'mt-5')}>
          {submitting ? 'Please wait…' : method === 'password' ? <>Sign in <ArrowRight size={16} aria-hidden /></> : <>Send email code <ArrowRight size={16} aria-hidden /></>}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-[#202124]/65">
        New to {SITE.shortName}?{' '}
        <Link to="/register" state={{ from }} className={AUTH_LINK_CLASS}>Create an account</Link>
      </p>
    </AuthShell>
  );
}
