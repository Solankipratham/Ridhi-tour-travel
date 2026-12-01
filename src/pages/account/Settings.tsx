import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Link2, Smartphone, Mail, Bell, ShieldCheck, ChevronRight, BadgeCheck,
  AlertCircle, LockKeyhole, UserCog,
} from 'lucide-react';
import { useAuth, usableChannels } from '@/context/AuthContext';
import { passwordSchema } from '@/lib/validation';
import { Alert } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { NotificationPref } from '@/types';

/**
 * Account settings:
 *  1. Linked identities (phone + email) — every change requires a fresh OTP
 *     sent to the NEW identity; identities are never merged automatically.
 *  2. Notification preference (only verified channels receive messages).
 *  3. Optional password management and session security.
 */
export default function Settings() {
  const { user, profile, role, updateProfile, linkEmail, linkPhone, setPassword, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const justLinked = (location.state as { linked?: boolean } | null)?.linked;

  const [linkMode, setLinkMode] = useState<'none' | 'phone' | 'email'>('none');
  const [linkValue, setLinkValue] = useState('');
  const [linkError, setLinkError] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [notice, setNotice] = useState(justLinked ? 'Identity verified and linked to your account.' : '');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);

  const channels = usableChannels(profile);

  const startLink = async () => {
    setLinkError('');
    setNotice('');
    setLinkBusy(true);

    try {
      const result = linkMode === 'email' ? await linkEmail(linkValue) : await linkPhone(linkValue);
      if (result.error) {
        setLinkError(result.error);
        return;
      }

      navigate('/verify-otp', {
        state: {
          method: linkMode,
          identifier: linkValue.trim(),
          linking: true,
          from: '/account/settings',
          // Needed when secure email change asks for a second code at the old address.
          currentEmail: user?.email ?? '',
        },
      });
    } catch {
      setLinkError('Something went wrong. Please try again.');
    } finally {
      setLinkBusy(false);
    }
  };

  const setPref = async (pref: NotificationPref) => {
    setNotice('');
    const { error } = await updateProfile({ notification_pref: pref });
    setNotice(error ?? 'Notification preference updated.');
  };

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordError('');
    setNotice('');

    const parsed = passwordSchema.safeParse({ password: newPassword, confirm: confirmPassword });
    if (!parsed.success) {
      setPasswordError(parsed.error.issues[0]?.message ?? 'Choose a valid password.');
      return;
    }

    setPasswordBusy(true);
    try {
      const result = await setPassword(newPassword);
      if (result.error) {
        setPasswordError(result.error);
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Password updated. You can use it for faster sign-in next time.');
    } catch {
      setPasswordError('Could not update your password. Please try again.');
    } finally {
      setPasswordBusy(false);
    }
  };

  const openLink = (mode: 'phone' | 'email') => {
    setLinkMode(mode);
    setLinkValue('');
    setLinkError('');
    setNotice('');
  };

  return (
    <div className="max-w-2xl space-y-5">
      {notice && <Alert type="success">{notice}</Alert>}
      {linkError && <Alert type="error">{linkError}</Alert>}
      {passwordError && <Alert type="error">{passwordError}</Alert>}

      {/* Linked identities */}
      <section className="portal-card p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="portal-icon-tile !h-8 !w-8">
            <Link2 size={16} aria-hidden />
          </span>
          <h2 className="font-sans text-base font-semibold text-portal-ink">Linked identities</h2>
        </div>
        <p className="portal-copy mb-4">
          Sign in with either identity. Adding or changing one always requires a new OTP sent to
          that contact — accounts are never merged automatically.
        </p>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-portal-line bg-portal-bg px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <Smartphone size={16} className="shrink-0 text-portal-muted" aria-hidden />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-portal-ink">{profile?.phone ?? 'No mobile linked'}</p>
                <p className="portal-label">Indian mobile number</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              {profile?.phone_verified && (
                <span className="portal-badge-verified">
                  <BadgeCheck size={14} aria-hidden /> Verified
                </span>
              )}
              <button
                type="button"
                onClick={() => openLink('phone')}
                className="text-xs font-semibold text-portal-accent hover:underline"
              >
                {profile?.phone_verified ? 'Change' : 'Link & verify'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-portal-line bg-portal-bg px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <Mail size={16} className="shrink-0 text-portal-muted" aria-hidden />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-portal-ink">{profile?.email ?? 'No email linked'}</p>
                <p className="portal-label">Email address</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              {profile?.email_verified && (
                <span className="portal-badge-verified">
                  <BadgeCheck size={14} aria-hidden /> Verified
                </span>
              )}
              <button
                type="button"
                onClick={() => openLink('email')}
                className="text-xs font-semibold text-portal-accent hover:underline"
              >
                {profile?.email_verified ? 'Change email' : 'Link & verify'}
              </button>
            </div>
          </div>
        </div>

        {/* Dedicated security screens */}
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Link
            to="/account/change-email"
            className="flex items-center justify-between gap-3 rounded-xl border border-portal-line bg-portal-bg px-4 py-3 transition hover:border-portal-accent/40"
          >
            <span className="flex min-w-0 items-center gap-3">
              <Mail size={16} className="shrink-0 text-portal-muted" aria-hidden />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-portal-ink">Change email</span>
                <span className="portal-label">Dedicated secure flow</span>
              </span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-portal-muted" aria-hidden />
          </Link>
          <Link
            to="/account/security"
            className="flex items-center justify-between gap-3 rounded-xl border border-portal-line bg-portal-bg px-4 py-3 transition hover:border-portal-accent/40"
          >
            <span className="flex min-w-0 items-center gap-3">
              <UserCog size={16} className="shrink-0 text-portal-muted" aria-hidden />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-portal-ink">Security centre</span>
                <span className="portal-label">Reauthenticate &amp; change password</span>
              </span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-portal-muted" aria-hidden />
          </Link>
        </div>

        {linkMode !== 'none' && (
          <div className="mt-4 rounded-xl border border-portal-gold/30 bg-portal-gold-soft p-4">
            <p className="text-sm font-semibold text-portal-ink">
              {linkMode === 'email' ? 'Add or change email address' : 'Add or change mobile number'}
            </p>
            <p className="portal-copy mt-1">
              We'll send a verification code to prove you control it. The identity is only linked
              after you enter that code.
            </p>

            {linkMode === 'phone' ? (
              <div className="mt-3 flex gap-2">
                <span className="flex items-center rounded-lg border border-portal-line bg-portal-surface px-3 text-sm font-semibold text-portal-muted">+91</span>
                <input
                  className="portal-input"
                  inputMode="tel"
                  placeholder="98765 43210"
                  maxLength={16}
                  value={linkValue}
                  onChange={(e) => setLinkValue(e.target.value)}
                  aria-label="Mobile number to link"
                />
              </div>
            ) : (
              <input
                type="email"
                className="portal-input mt-3"
                placeholder="you@example.com"
                maxLength={254}
                value={linkValue}
                onChange={(e) => setLinkValue(e.target.value)}
                aria-label="Email address to link"
              />
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => void startLink()} disabled={linkBusy || !linkValue.trim()} className="portal-btn-primary !min-h-8 !px-3 !py-1.5 !text-xs">
                {linkBusy ? 'Sending code…' : 'Send verification code'}
              </button>
              <button type="button" onClick={() => setLinkMode('none')} className="portal-btn-ghost !min-h-8 !px-3 !py-1.5 !text-xs">
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Password (optional; real Supabase Auth update) */}
      <section className="portal-card p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="portal-icon-tile !h-8 !w-8">
            <LockKeyhole size={16} aria-hidden />
          </span>
          <h2 className="font-sans text-base font-semibold text-portal-ink">Password</h2>
        </div>
        <p className="portal-copy mb-4">
          Optional: set a password for faster sign-in. You can still use an email or phone code any time.
        </p>

        <form onSubmit={(e) => void savePassword(e)} className="space-y-3">
          <div>
            <label htmlFor="settings-new-password" className="mb-1.5 block text-xs font-medium text-portal-ink">New password</label>
            <input
              id="settings-new-password"
              type="password"
              className="portal-input"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              value={newPassword}
              onChange={(e) => { setNewPassword(e.target.value); setPasswordError(''); }}
              required
            />
          </div>
          <div>
            <label htmlFor="settings-confirm-password" className="mb-1.5 block text-xs font-medium text-portal-ink">Confirm password</label>
            <input
              id="settings-confirm-password"
              type="password"
              className="portal-input"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              value={confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); setPasswordError(''); }}
              required
            />
          </div>
          <button type="submit" disabled={passwordBusy} className="portal-btn-primary !min-h-8 !px-3 !py-1.5 !text-xs">
            {passwordBusy ? 'Saving…' : 'Update password'}
          </button>
        </form>
      </section>

      {/* Notifications */}
      <section className="portal-card p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="portal-icon-tile !h-8 !w-8">
            <Bell size={16} aria-hidden />
          </span>
          <h2 className="font-sans text-base font-semibold text-portal-ink">Notifications</h2>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {([['sms', 'SMS only'], ['email', 'Email only'], ['both', 'Both']] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => void setPref(key)}
              aria-pressed={profile?.notification_pref === key}
              className={cn('portal-chip w-full justify-center !px-2', profile?.notification_pref === key && 'portal-chip-active')}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-lg bg-portal-bg px-4 py-3">
          <p className="text-sm font-semibold text-portal-ink">Active channels</p>
          {channels.length === 0 ? (
            <span className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#8E6E3C]">
              <AlertCircle size={13} aria-hidden /> No verified contact — booking updates cannot be delivered.
            </span>
          ) : (
            <p className="portal-copy mt-1">Updates will be sent by {channels.join(' and ')} (verified only).</p>
          )}
        </div>
      </section>

      {/* Security */}
      <section className="portal-card p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="portal-icon-tile !h-8 !w-8">
            <ShieldCheck size={16} aria-hidden />
          </span>
          <h2 className="font-sans text-base font-semibold text-portal-ink">Security</h2>
        </div>

        <ul className="space-y-3 text-sm text-portal-muted">
          <li className="flex items-start gap-2.5">
            <BadgeCheck size={15} className="mt-0.5 shrink-0 text-portal-success" aria-hidden />
            Verified OTP sign-in is always available, even without a password.
          </li>
          <li className="flex items-start gap-2.5">
            <BadgeCheck size={15} className="mt-0.5 shrink-0 text-portal-success" aria-hidden />
            Sessions persist securely and refresh tokens rotate automatically.
          </li>
          <li className="flex items-start gap-2.5">
            <BadgeCheck size={15} className="mt-0.5 shrink-0 text-portal-success" aria-hidden />
            Role: <strong className="capitalize text-portal-ink">{role}</strong> — assigned server-side only.
          </li>
          <li className="flex items-start gap-2.5">
            <BadgeCheck size={15} className="mt-0.5 shrink-0 text-portal-success" aria-hidden />
            Account ID: <code className="rounded bg-portal-bg px-1.5 py-0.5 text-xs">{user?.id.slice(0, 8)}…</code>
          </li>
        </ul>

        <button
          type="button"
          onClick={async () => { await signOut(); navigate('/login'); }}
          className="portal-btn-secondary mt-5 !border-portal-danger/30 !text-portal-danger hover:!bg-portal-danger-soft"
        >
          Sign out of this device
        </button>
      </section>

      <button
        type="button"
        onClick={() => navigate('/account/profile')}
        className="portal-card-hover flex w-full items-center justify-between px-5 py-4 text-left"
      >
        <span>
          <span className="block text-sm font-semibold text-portal-ink">Edit profile details</span>
          <span className="portal-label">Name, avatar and contact points</span>
        </span>
        <ChevronRight size={17} className="text-portal-muted" aria-hidden />
      </button>
    </div>
  );
}
