import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Camera, Save, BadgeCheck, AlertCircle, Trash2, ImagePlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { profileSchema } from '@/lib/validation';
import { Alert, Spinner } from '@/components/ui';
import { Avatar } from '@/components/Avatar';
import { cn } from '@/lib/utils';
import type { NotificationPref } from '@/types';
import { supabase } from '@/lib/supabase';

type ProfileForm = { fullName: string; notificationPref: NotificationPref };

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

/** Only deletes files the signed-in user owns (their own folder prefix). */
function ownAvatarPath(url: string | null | undefined, userId: string | undefined): string | null {
  if (!url || !userId || !url.startsWith('https://')) return null;
  const marker = '/storage/v1/object/public/avatars/';
  const index = url.indexOf(marker);
  if (index < 0) return null;
  const path = decodeURIComponent(url.slice(index + marker.length));
  return path.startsWith(`${userId}/`) ? path : null;
}

export default function Profile() {
  const { user, profile, profileLoading, updateProfile } = useAuth();
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState('');
  const [photoMessage, setPhotoMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isDirty },
  } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: profile?.full_name ?? '', notificationPref: profile?.notification_pref ?? 'both' },
  });

  useEffect(() => {
    if (profile) {
      reset({ fullName: profile.full_name, notificationPref: profile.notification_pref });
    }
  }, [profile, reset]);

  // Object URLs are revoked when replaced or when the page unmounts.
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const onSubmit = async (values: ProfileForm) => {
    setStatus('saving');
    setError('');
    const { error: err } = await updateProfile({
      full_name: values.fullName,
      notification_pref: values.notificationPref,
    });
    if (err) {
      setStatus('idle');
      setError(err);
      return;
    }
    setStatus('saved');
    window.setTimeout(() => setStatus('idle'), 2500);
  };

  const onSelectFile = (file: File | undefined) => {
    if (!file) return;
    setError('');
    setPhotoMessage('');

    if (!AVATAR_TYPES.includes(file.type)) {
      setError('Please upload a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError('Image must be under 2 MB.');
      return;
    }

    if (preview) URL.revokeObjectURL(preview);
    setSelectedFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const uploadAvatar = async () => {
    if (!selectedFile || !user) return;
    setUploading(true);
    setError('');
    setPhotoMessage('');

    try {
      const ext = selectedFile.type.split('/')[1] === 'jpeg' ? 'jpg' : selectedFile.type.split('/')[1] ?? 'png';
      const path = `${user.id}/avatar-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage.from('avatars').upload(path, selectedFile, {
        upsert: false,
        contentType: selectedFile.type,
      });
      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      const { error: saveError } = await updateProfile({ avatar_url: data.publicUrl });
      if (saveError) throw new Error(saveError);

      const previous = ownAvatarPath(profile?.avatar_url, user.id);
      if (previous && previous !== path) {
        await supabase.storage.from('avatars').remove([previous]);
      }

      setPhotoMessage('Profile photo updated.');
      setSelectedFile(null);
      if (preview) {
        URL.revokeObjectURL(preview);
        setPreview(null);
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch {
      setError('Upload failed. Please try a smaller JPG, PNG or WebP image.');
    } finally {
      setUploading(false);
    }
  };

  const removeAvatar = async () => {
    if (!user) return;
    setUploading(true);
    setError('');
    setPhotoMessage('');

    try {
      const { error: saveError } = await updateProfile({ avatar_url: null });
      if (saveError) throw new Error(saveError);

      const path = ownAvatarPath(profile?.avatar_url, user.id);
      if (path) await supabase.storage.from('avatars').remove([path]);

      setPhotoMessage('Profile photo removed.');
      setSelectedFile(null);
      if (preview) {
        URL.revokeObjectURL(preview);
        setPreview(null);
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch {
      setError('Could not remove the photo. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  if (profileLoading && !profile) return <Spinner className="h-8 w-8" />;

  const pref = watch('notificationPref');
  const displaySrc = preview ?? profile?.avatar_url;
  const hasPhoto = Boolean(displaySrc);

  return (
    <div className="max-w-2xl space-y-5">
      {error && <Alert type="error">{error}</Alert>}
      {status === 'saved' && <Alert type="success">Profile saved.</Alert>}
      {photoMessage && <Alert type="success">{photoMessage}</Alert>}

      {/* Avatar with preview, replace and remove */}
      <section id="photo" className="portal-card scroll-mt-32 p-5">
        <div className="flex flex-wrap items-center gap-5">
          <Avatar
            src={displaySrc}
            userId={user?.id}
            fullName={profile?.full_name}
            email={profile?.email ?? user?.email}
            size={76}
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-portal-ink">
              {uploading ? 'Saving photo…' : selectedFile ? 'Ready to upload' : 'Profile photo'}
            </p>
            <p className="portal-copy mt-1">
              JPG, PNG or WebP, up to 2 MB. Stored in your private upload folder; only you can replace or delete it.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <label className="portal-btn-secondary !min-h-8 !px-3 !py-1.5 !text-xs">
                <ImagePlus size={14} aria-hidden /> {hasPhoto ? 'Replace photo' : 'Upload photo'}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={uploading}
                  onChange={(e) => onSelectFile(e.target.files?.[0])}
                />
              </label>
              {selectedFile && (
                <button type="button" onClick={() => void uploadAvatar()} disabled={uploading} className="portal-btn-primary !min-h-8 !px-3 !py-1.5 !text-xs">
                  <Camera size={14} aria-hidden /> Save photo
                </button>
              )}
              {hasPhoto && !selectedFile && (
                <button type="button" onClick={() => void removeAvatar()} disabled={uploading} className="portal-btn-ghost !min-h-8 !px-3 !py-1.5 !text-xs !text-portal-danger hover:!bg-portal-danger-soft">
                  <Trash2 size={14} aria-hidden /> Remove
                </button>
              )}
              {selectedFile && (
                <button
                  type="button"
                  className="portal-btn-ghost !min-h-8 !px-3 !py-1.5 !text-xs"
                  onClick={() => {
                    if (preview) URL.revokeObjectURL(preview);
                    setPreview(null);
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="portal-card space-y-5 p-5 sm:p-6">
        <div>
          <label htmlFor="pf-name" className="mb-1.5 block text-xs font-medium text-portal-ink">Full name</label>
          <input
            id="pf-name"
            className={cn('portal-input', errors.fullName && 'portal-input-error')}
            maxLength={120}
            {...register('fullName')}
          />
          {errors.fullName && <p className="mt-1 text-xs text-portal-danger">{errors.fullName.message}</p>}
        </div>

        <div>
          <p className="mb-1.5 text-xs font-medium text-portal-ink">Verified contact details</p>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-portal-line bg-portal-bg px-4 py-3">
              <span className="min-w-0 break-all text-sm text-portal-ink">{profile?.phone ?? 'No mobile number'}</span>
              {profile?.phone_verified ? (
                <span className="portal-badge-verified">
                  <BadgeCheck size={14} aria-hidden /> Verified
                </span>
              ) : (
                <span className="portal-badge-pending">
                  <AlertCircle size={14} aria-hidden /> Not verified
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-portal-line bg-portal-bg px-4 py-3">
              <span className="min-w-0 break-all text-sm text-portal-ink">{profile?.email ?? 'No email address'}</span>
              {profile?.email_verified ? (
                <span className="portal-badge-verified">
                  <BadgeCheck size={14} aria-hidden /> Verified
                </span>
              ) : (
                <span className="portal-badge-pending">
                  <AlertCircle size={14} aria-hidden /> Not verified
                </span>
              )}
            </div>
          </div>
          <p className="portal-label mt-2">
            Contact details are changed via Settings → Linked identities (OTP verification required).
          </p>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-portal-ink">Notification preference</legend>
          <div className="grid grid-cols-3 gap-2">
            {([['sms', 'SMS only'], ['email', 'Email only'], ['both', 'Both']] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => reset({ ...watch(), notificationPref: key })}
                aria-pressed={pref === key}
                className={cn('portal-chip w-full justify-center !px-2', pref === key && 'portal-chip-active')}
              >
                {label}
              </button>
            ))}
          </div>
          <input type="hidden" {...register('notificationPref')} />
          <p className="portal-label mt-2">
            Notifications are sent only to verified contacts matching your preference.
          </p>
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={status === 'saving' || !isDirty} className="portal-btn-primary">
            {status === 'saving' ? <Spinner className="!h-4 !w-4" /> : <Save size={15} aria-hidden />}
            Save changes
          </button>
          {isDirty && <span className="portal-label">Unsaved changes</span>}
        </div>
      </form>

      <div className="portal-card bg-portal-bg p-5">
        <p className="text-sm font-semibold text-portal-ink">Account created</p>
        <p className="portal-copy mt-1">
          {profile?.created_at ? new Date(profile.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}
        </p>
        <p className="portal-label mt-2 break-all">User ID: {user?.id}</p>
      </div>
    </div>
  );
}
