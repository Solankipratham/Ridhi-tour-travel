import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * One avatar for every customer surface.
 *
 * Priority: uploaded HTTPS photo (or a local preview) -> deterministic
 * initials fallback. The palette is derived from the immutable auth user id,
 * so a traveller's colour never changes between refreshes. A failed photo
 * silently falls back to initials instead of showing a broken-image icon.
 */
const PALETTES = [
  { bg: '#EAF2FB', fg: '#315F95' },
  { bg: '#F5EEE1', fg: '#8E6E3C' },
  { bg: '#E8F4EF', fg: '#2E7D5B' },
  { bg: '#EEEFF8', fg: '#4A5486' },
  { bg: '#EDF1F6', fg: '#4B5A70' },
  { bg: '#F3EAF4', fg: '#6B4B74' },
] as const;

export function hashAvatarSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function avatarInitials(fullName?: string | null, email?: string | null): string {
  const name = (fullName ?? '').trim();
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean);
    const first = parts[0] ?? '';
    if (parts.length === 1) return first.slice(0, 2).toUpperCase() || 'RT';
    const last = parts[parts.length - 1] ?? first;
    return `${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase() || 'RT';
  }

  // No name yet (e.g. mid-registration): use the email's local part,
  // preferring dot/hyphen/underscore separated words ("asha.patel" -> AP).
  const local = (email ?? '').split('@')[0] ?? '';
  const emailParts = local.split(/[._-]+/).filter(Boolean);
  if (emailParts.length > 1) {
    return `${emailParts[0]?.[0] ?? ''}${emailParts[1]?.[0] ?? ''}`.toUpperCase() || 'RT';
  }
  return (local.replace(/[^a-zA-Z]/g, '').slice(0, 2) || 'RT').toUpperCase();
}

export function avatarPalette(seed: string): { bg: string; fg: string } {
  return PALETTES[hashAvatarSeed(seed) % PALETTES.length] ?? PALETTES[0];
}

interface AvatarProps {
  src?: string | null;
  userId?: string | null;
  fullName?: string | null;
  email?: string | null;
  size?: number | string;
  className?: string;
  alt?: string;
}

export function Avatar({
  src,
  userId,
  fullName,
  email,
  size = 40,
  className,
  alt,
}: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const seed = userId || fullName || email || 'riddhi-travels';
  const palette = avatarPalette(seed);
  const initials = avatarInitials(fullName, email);
  const hasPhoto = typeof src === 'string'
    && (src.startsWith('https://') || src.startsWith('blob:'))
    && !failed;
  const dimension = typeof size === 'number' ? `${size}px` : size;

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <span
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-sans font-semibold leading-none ring-1 ring-portal-line/70',
        className,
      )}
      style={{
        width: dimension,
        height: dimension,
        backgroundColor: palette.bg,
        color: palette.fg,
        fontSize: `calc(${dimension} * 0.36)`,
      }}
    >
      {hasPhoto ? (
        <img
          src={src ?? ''}
          alt={alt ?? `${fullName || 'Customer'} profile photo`}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span role="img" aria-label={alt ?? `${fullName || 'Customer'} avatar`}>
          {initials}
        </span>
      )}
    </span>
  );
}

export default Avatar;
