import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, ShieldCheck, KeyRound, RefreshCw, BadgeCheck, Mail,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Alert } from '@/components/ui';
import { useAuth, OTP_MAX_LENGTH, RESEND_COOLDOWN_SECONDS } from '@/context/AuthContext';
import { passwordSchema } from '@/lib/validation';
import { cn, formatDateTime } from '@/lib/utils';

/**
 * Security centre: real reauthentication before a sensitive change.
 *
 *  1. "Verify it's you" — supabase.auth.reauthenticate() emails a 6-digit code,
 *     verified with verifyOtp({ type: 'reauthentication' }).
 *  2. Only after a verified reauth does the change-password form unlock
 *     (Supabase enforces the same rule server-side for secure changes).
 *  3. Recent security activity from the user's own timeline.
 */
export default function AccountSecurity() {
  const {
    user, profile, role, reauthenticate, verifyReauthOtp, setPassword, signOut,
  } = useAuth();

  // --- reauthentication state ---
  const [reauthSent, setReauthSent] = useState(false);
  const [reauthVerified, setReauthVerified] = useState(false);
  const [code, setCode] = useState('');
  const [reauthError, setReauthError] = useState('');
  const [reauthNotice, setReauthNotice] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // --- password state ---
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);

  // --- recent security activity ---
  const [events, setEvents] = useState<Array<{ id: string; event_type: string; title: string; created_at: string }>>([]);
  const [eventsLoaded, setEventsLoaded] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const loadEvents = useCallback(async () => {
    if (!user) return;
    try {
      const { supabase } = await import('@/lib/supabase');
      const { data, error } = await supabase
        .from('user_activity')
        .select('id, event_type, title, created_at')
        .eq('user_id', user.id)
        .in('event_type', [
          'password_changed',
          'email_changed',
          'phone_changed',
          'identity_linked',
          'identity_unlinked',
          'mfa_factor_added',
          'mfa_factor_removed',
          'reauthentication',
          'invitation_accepted',
        ])
        .order('created_at', { ascending: false })
        .limit(8);
      if (!error) setEvents((data ?? []) as Array<{ id: string; event_type: string; title: string; created_at: string }>);
    } catch {
      // Non-fatal: the timeline is supplementary.
    } finally {
      setEventsLoaded(true);
    }
  }, [user]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const onSendCode = async () => {
    setReauthError('');
    setReauthNotice('');
    setSending(true);
    try {
      const result = await reauthenticate();
      if (result.error) {
        setReauthError(result.error);
        return;
      }
      setReauthSent(true);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setReauthNotice('We emailed you a 6-digit code. Enter it below to confirm it is you.');
    } catch {
      setReauthError('Could not send the verification code. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const onVerifyCode = async (event: FormEvent) => {
    event.preventDefault();
    setReauthError('');
    setReauthNotice('');
    if (!/^\d{6}$/.test(code)) {
      setReauthError(`Enter the ${OTP_MAX_LENGTH}-digit code`);
      return;
    }
    setVerifying(true);
    try {
      const result = await verifyReauthOtp(code);
      if (result.error) {
        setReauthError(result.error);
        return;
      }
      setReauthVerified(true);
      setReauthNotice('Identity confirmed. You can now make sensitive changes.');
    } catch {
      setReauthError('Verification failed. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  const onChangePassword = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordError('');

    const parsed = passwordSchema.safeParse({ password: newPassword, confirm: confirmPassword });
    if (!parsed.success) {
      setPasswordError(parsed.error.issues[0]?.message ?? 'Choose a valid password.');
      return;
    }

    setPasswordBusy(true);
    try {
      const result = await setPassword(parsed.data.password);
      if (result.error) {
        setPasswordError(result.error);
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      setReauthVerified(false);
      setReauthSent(false);
      setCode('');
      setReauthNotice('Password updated. Verify again before the next sensitive change.');
      void loadEvents();
    } catch {
      setPasswordError('Could not update your password. Please try again.');
    } finally {
      setPasswordBusy(false);
    }
  };

  const formatDate = (iso: string) => formatDateTime(iso);

  return (
    <>
      <Seo
        title="Security"
        description="Verify your identity and manage security for your Riddhi Tour & Travels account."
        path="/account/security"
        noindex
      />

      <div className="mx-auto max-w-2xl space-y-5">
        <Link
          to="/account/settings"
          className="inline-flex items-center gap-1.5 text-sm text-navy-500 hover:text-navy-800"
        >
          <ArrowLeft size={15} aria-hidden /> Back to settings
        </Link>

        {/* Identity verification (reauthentication) */}
        <section className="rounded-2xl border border-navy-100 bg-white p-6 shadow-card">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-navy-950 text-gold-400">
              <ShieldCheck size={17} aria-hidden />
            </span>
            <h1 className="font-display text-lg font-semibold text-navy-950">Verify it&apos;s you</h1>
            {reauthVerified && (
              <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                <BadgeCheck size={13} aria-hidden /> Verified
              </span>
            )}
          </div>

          <p className="mb-4 text-sm text-navy-600">
            Sensitive changes — like updating your password — require a fresh code sent to{' '}
            <strong className="text-navy-900">{user?.email}</strong>. This is a real Supabase
            reauthentication, not a formality.
          </p>

          {reauthError && <div className="mb-4"><Alert type="error">{reauthError}</Alert></div>}
          {reauthNotice && <div className="mb-4"><Alert type="success">{reauthNotice}</Alert></div>}

          {!reauthSent ? (
            <button type="button" onClick={() => void onSendCode()} disabled={sending} className="btn-primary !py-2.5">
              {sending ? 'Sending code…' : (<>Send verification code <Mail size={15} aria-hidden /></>)}
            </button>
          ) : !reauthVerified ? (
            <form onSubmit={onVerifyCode} className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="reauth-code" className="label">6-digit code</label>
                <input
                  id="reauth-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d*"
                  maxLength={OTP_MAX_LENGTH}
                  placeholder="••••••"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, OTP_MAX_LENGTH))}
                  className="input w-44 text-center font-display tracking-[0.35em]"
                />
              </div>
              <button
                type="submit"
                disabled={code.length !== OTP_MAX_LENGTH || verifying}
                className="btn-primary !py-2.5"
              >
                {verifying ? 'Verifying…' : 'Confirm identity'}
              </button>
              <button
                type="button"
                onClick={() => void onSendCode()}
                disabled={cooldown > 0 || sending}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-gold-700 hover:underline disabled:opacity-60"
              >
                <RefreshCw size={14} aria-hidden />
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
              </button>
            </form>
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              Identity confirmed for this session. You can make sensitive changes below.
            </div>
          )}
        </section>

        {/* Change password — unlocked only after reauthentication */}
        <section className="rounded-2xl border border-navy-100 bg-white p-6 shadow-card">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-navy-950 text-gold-400">
              <KeyRound size={17} aria-hidden />
            </span>
            <h2 className="font-display text-lg font-semibold text-navy-950">Change password</h2>
          </div>

          {!reauthVerified ? (
            <p className="rounded-xl border border-navy-100 bg-navy-50 px-4 py-3 text-sm text-navy-600">
              Confirm your identity above to unlock password changes.
            </p>
          ) : (
            <>
              {passwordError && <div className="mb-4"><Alert type="error">{passwordError}</Alert></div>}
              <form onSubmit={onChangePassword} className="space-y-3">
                <div>
                  <label htmlFor="sec-new-password" className="label">New password</label>
                  <input
                    id="sec-new-password"
                    type="password"
                    className="input"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    value={newPassword}
                    onChange={(e) => { setNewPassword(e.target.value); setPasswordError(''); }}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="sec-confirm-password" className="label">Confirm password</label>
                  <input
                    id="sec-confirm-password"
                    type="password"
                    className="input"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    value={confirmPassword}
                    onChange={(e) => { setConfirmPassword(e.target.value); setPasswordError(''); }}
                    required
                  />
                </div>
                <button type="submit" disabled={passwordBusy} className="btn-primary !py-2.5">
                  {passwordBusy ? 'Saving…' : 'Update password'}
                </button>
              </form>
            </>
          )}
        </section>

        {/* Account facts + quick links */}
        <section className="rounded-2xl border border-navy-100 bg-white p-6 shadow-card">
          <h2 className="mb-3 font-display text-lg font-semibold text-navy-950">Account</h2>
          <ul className="space-y-2.5 text-sm text-navy-600">
            <li className="flex items-center justify-between gap-3">
              <span>Email</span>
              <span className="flex items-center gap-2 font-medium text-navy-900">
                {user?.email ?? '—'}
                {profile?.email_verified && <BadgeCheck size={14} className="text-emerald-600" aria-hidden />}
              </span>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span>Phone</span>
              <span className="flex items-center gap-2 font-medium text-navy-900">
                {profile?.phone ?? '—'}
                {profile?.phone_verified && <BadgeCheck size={14} className="text-emerald-600" aria-hidden />}
              </span>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span>Role</span>
              <span className="font-medium capitalize text-navy-900">{role}</span>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span>Account ID</span>
              <code className="rounded bg-navy-50 px-1.5 py-0.5 text-xs">{user?.id.slice(0, 8)}…</code>
            </li>
          </ul>

          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/account/change-email" className="btn-outline !py-2 text-sm">
              Change email
            </Link>
            <button
              type="button"
              onClick={async () => { await signOut(); window.location.href = '/login'; }}
              className="btn-outline !border-red-200 !py-2 text-sm !text-red-600 hover:!bg-red-50"
            >
              Sign out everywhere
            </button>
          </div>
        </section>

        {/* Recent security activity */}
        <section className="rounded-2xl border border-navy-100 bg-white p-6 shadow-card">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-navy-950">Recent security activity</h2>
            <button
              type="button"
              onClick={() => void loadEvents()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-gold-700 hover:underline"
            >
              <RefreshCw size={12} aria-hidden /> Refresh
            </button>
          </div>

          {!eventsLoaded ? (
            <p className="text-sm text-navy-500">Loading activity…</p>
          ) : events.length === 0 ? (
            <p className="text-sm text-navy-500">No security events recorded yet.</p>
          ) : (
            <ul className="divide-y divide-navy-100">
              {events.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className={cn('text-sm font-medium text-navy-900')}>{item.title}</span>
                  <span className="shrink-0 text-xs text-navy-500">{formatDate(item.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
