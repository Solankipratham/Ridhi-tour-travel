// ---------------------------------------------------------------------------
// Deterministic avatar fallback. The palette must come from the immutable
// auth user id so a customer's colour never changes between refreshes, and
// initials must degrade safely when names/email are missing.
// ---------------------------------------------------------------------------
import { describe, it, expect, vi } from 'vitest';
import { fakeSupabase } from '../helpers';

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => fakeSupabase.createClient(),
}));

import { avatarInitials, avatarPalette, hashAvatarSeed } from '@/components/Avatar';

describe('hashAvatarSeed', () => {
  it('is deterministic and non-negative', () => {
    const id = '13fca28d-cac3-462d-ae37-c3ddf0f95ee5';
    expect(hashAvatarSeed(id)).toBe(hashAvatarSeed(id));
    expect(hashAvatarSeed(id)).toBeGreaterThanOrEqual(0);
    expect(hashAvatarSeed('')).toBe(0);
  });
});

describe('avatarPalette', () => {
  it('returns the same palette for the same user id', () => {
    const id = 'user-1';
    expect(avatarPalette(id)).toEqual(avatarPalette(id));
  });

  it('returns a valid hex background/foreground pair', () => {
    const palette = avatarPalette('some-seed');
    expect(palette.bg).toMatch(/^#[0-9A-F]{6}$/);
    expect(palette.fg).toMatch(/^#[0-9A-F]{6}$/);
  });
});

describe('avatarInitials', () => {
  it('uses the first and last name for a full name', () => {
    expect(avatarInitials('Asha Patel')).toBe('AP');
    expect(avatarInitials('  Riddhi   Tour   Travels  ')).toBe('RT');
  });

  it('uses two letters of a single name', () => {
    expect(avatarInitials('Asha')).toBe('AS');
  });

  it('falls back to the email local part, then to RT', () => {
    expect(avatarInitials(null, 'asha.patel@example.com')).toBe('AP');
    expect(avatarInitials('', '123@example.com')).toBe('RT');
    expect(avatarInitials()).toBe('RT');
  });

  it('never returns an empty string', () => {
    for (const value of ['', ' ', '-', '🔥']) {
      expect(avatarInitials(value).length).toBeGreaterThan(0);
    }
  });
});
