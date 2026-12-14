import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, LockKeyhole } from 'lucide-react';
import AuthShell, { AUTH_INPUT_CLASS, AUTH_LABEL_CLASS, AUTH_LINK_CLASS, AUTH_PRIMARY_BUTTON_CLASS } from '@/pages/auth/AuthShell';
import { useAuth } from '@/context/AuthContext';
import { passwordSchema } from '@/lib/validation';
import { supabase } from '@/lib/supabase';

interface ResetLocationState {
  email?: string;
  recoveryVerified?: boolean;
}

function getPasswordStrength(value: string) {
  if (!value) return null;
  const score = [
    value.length >= 8,
    value.length >= 12,
    /[a-z]/.test(value) && /[A-Z]/.test(value),
    /\d/.test(value),
    /[^A-Za-z0-9]/.test(value),
  ].filter(Boolean).length;
  const label = score <= 1 ? 'Weak' : score === 2 ? 'Fair' : score <= 4 ? 'Good' : 'Strong';
  return { score, label };
}

export default function ResetPassword() {
  const { setPassword, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as ResetLocationState | null) ?? {};
  const email = state.email ?? '';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionFailure, setSessionFailure] = useState('');
  const strength = getPasswordStrength(newPassword);

  useEffect(() => {
    let active = true;
    if (!state.recoveryVerified) {
      navigate('/forgot-password', {
        replace: true,
        state: { notice: 'Verify a recovery code before choosing a new password.' },
      });
      return () => { active = false; };
    }

    supabase.auth.getUser().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError || !data.user) {
        navigate('/forgot-password', {
          replace: true,
          state: { notice: 'Your recovery session is missing or expired. Request a new recovery code.' },
        });
        return;
      }
      setCheckingSession(false);
    }).catch(() => {
      if (!active) return;
      setSessionFailure('We could not verify your recovery session. Please try again.');
      setCheckingSession(false);
    });
    return () => { active = false; };
  }, [navigate, state.recoveryVerified]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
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
      await signOut();
      navigate('/login', { replace: true, state: { passwordUpdated: true } });
    } catch {
      setError('Could not update your password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      seoTitle="Set a new password"
      seoDescription="Choose a new password for your Riddhi Tour & Travels account."
      path="/reset-password"
      eyebrow="Password reset"
      heading="Choose a new password"
      intro={email
        ? `Your recovery code for ${email} is verified. Choose a new password.`
        : 'Your recovery code is verified. Choose a new password.'}
      error={error || sessionFailure}
      info={checkingSession ? 'Checking your recovery session…' : undefined}
      footer={<p className="text-sm text-[#202124]/60">Need a new code? <Link to="/forgot-password" className={AUTH_LINK_CLASS}>Request another</Link></p>}
    >
      {checkingSession ? (
        <p role="status" className="text-center text-sm text-[#202124]/60">Checking your recovery session…</p>
      ) : sessionFailure ? (
        <Link to="/forgot-password" className={AUTH_LINK_CLASS}>Request a new recovery code</Link>
      ) : (
        <>
          <Link to="/login" className="mb-6 inline-flex items-center gap-1.5 text-sm text-[#202124]/60 hover:text-[#202124]">
            <ArrowLeft size={15} aria-hidden /> Back to sign in
          </Link>
          <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#202124] text-[#B88A3B]">
            <LockKeyhole size={23} aria-hidden />
          </span>
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="reset-password" className={AUTH_LABEL_CLASS}>New password</label>
              <input
                id="reset-password"
                type="password"
                className={AUTH_INPUT_CLASS}
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                value={newPassword}
                onChange={(event) => { setNewPassword(event.target.value); setError(''); }}
                required
              />
              {strength && (
                <div className="mt-2" aria-live="polite">
                  <div
                    className="flex gap-1"
                    role="progressbar"
                    aria-label="Password strength"
                    aria-valuemin={0}
                    aria-valuemax={5}
                    aria-valuenow={strength.score}
                  >
                    {Array.from({ length: 5 }, (_, index) => (
                      <span key={index} className={`h-1.5 flex-1 rounded-full ${index < strength.score ? 'bg-[#B88A3B]' : 'bg-[#202124]/10'}`} />
                    ))}
                  </div>
                  <p className="mt-1 text-xs text-[#202124]/65">Password strength: {strength.label}</p>
                </div>
              )}
            </div>
            <div>
              <label htmlFor="reset-confirm" className={AUTH_LABEL_CLASS}>Confirm password</label>
              <input
                id="reset-confirm"
                type="password"
                className={AUTH_INPUT_CLASS}
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                value={confirmPassword}
                onChange={(event) => { setConfirmPassword(event.target.value); setError(''); }}
                required
              />
            </div>
            <button type="submit" disabled={submitting} className={AUTH_PRIMARY_BUTTON_CLASS}>
              {submitting ? 'Saving…' : <>Update password <ArrowRight size={16} aria-hidden /></>}
            </button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
