// ---------------------------------------------------------------------------
// Customer-account validation + security copy.
// Every OTP form input is constrained client-side, but authority stays with
// Supabase; these tests only prove the UI cannot submit junk.
// ---------------------------------------------------------------------------
import { describe, it, expect, vi } from 'vitest';
import { fakeSupabase } from '../helpers';

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => fakeSupabase.createClient(),
}));

import {
  loginEmailSchema,
  loginPhoneSchema,
  otpSchema,
  profileSchema,
  registerSchema,
  passwordSchema,
} from '@/lib/validation';
import { NO_ACCOUNT_EMAIL_MESSAGE, NO_ACCOUNT_PHONE_MESSAGE } from '@/lib/authMessages';
import { usableChannels } from '@/context/AuthContext';
import type { Profile } from '@/types';

function profile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: 'user-1',
    full_name: 'Asha Patel',
    phone: '+919876543210',
    email: 'asha@example.com',
    avatar_url: null,
    phone_verified: true,
    email_verified: true,
    notification_pref: 'both',
    marketing_opt_in: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('OTP and login validation', () => {
  it('accepts 6- to 8-digit codes and nothing else', () => {
    expect(otpSchema.safeParse({ otp: '123456' }).success).toBe(true);
    expect(otpSchema.safeParse({ otp: '12345678' }).success).toBe(true);
    expect(otpSchema.safeParse({ otp: '12345' }).success).toBe(false);
    expect(otpSchema.safeParse({ otp: '123456789' }).success).toBe(false);
    expect(otpSchema.safeParse({ otp: 'abcdef' }).success).toBe(false);
    expect(otpSchema.safeParse({ otp: '123456', extra: true }).success).toBe(false);
  });

  it('normalises and validates an email login identifier', () => {
    expect(loginEmailSchema.parse({ email: '  ASHA@Example.COM ' })).toEqual({ email: 'asha@example.com' });
    expect(loginEmailSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
  });

  it('validates Indian mobile login identifiers', () => {
    expect(loginPhoneSchema.safeParse({ phone: '98765 43210' }).success).toBe(true);
    expect(loginPhoneSchema.safeParse({ phone: '5876543210' }).success).toBe(false);
    expect(loginPhoneSchema.safeParse({ phone: '' }).success).toBe(false);
  });
});

describe('registration and profile validation', () => {
  const valid = {
    fullName: 'Asha Patel',
    email: 'asha@example.com',
    phone: '9876543210',
    password: 'StrongPass1',
    notificationPref: 'email',
    acceptTerms: true,
  };

  it('requires all registration fields and accepted terms', () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, acceptTerms: false }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, fullName: 'A' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, phone: '12345' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: 'short' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, role: 'admin' }).success).toBe(false);
  });

  it('rejects unknown columns in the profile update payload', () => {
    expect(profileSchema.safeParse({ fullName: 'Asha Patel', notificationPref: 'both' }).success).toBe(true);
    expect(
      profileSchema.safeParse({ fullName: 'Asha Patel', notificationPref: 'both', email: 'hacker@example.com' }).success,
    ).toBe(false);
  });

  it('requires a matching 8–72 character password', () => {
    expect(passwordSchema.safeParse({ password: 'StrongPass1', confirm: 'StrongPass1' }).success).toBe(true);
    expect(passwordSchema.safeParse({ password: 'short', confirm: 'short' }).success).toBe(false);
    expect(passwordSchema.safeParse({ password: 'StrongPass1', confirm: 'Different1' }).success).toBe(false);
  });
});

describe('account-missing copy', () => {
  it('uses the exact required message for email', () => {
    expect(NO_ACCOUNT_EMAIL_MESSAGE).toBe('No account found with this email. Please create an account first.');
  });

  it('uses a distinct, explicit message for mobile', () => {
    expect(NO_ACCOUNT_PHONE_MESSAGE).toBe('No account found with this mobile number. Please create an account first.');
  });
});

describe('usableChannels', () => {
  it('returns nothing until a contact is verified', () => {
    expect(usableChannels(null)).toEqual([]);
    expect(usableChannels(profile({ phone_verified: false, email_verified: false }))).toEqual([]);
  });

  it('honours the preference and only includes verified contacts', () => {
    expect(usableChannels(profile({ notification_pref: 'sms', email_verified: true }))).toEqual(['sms']);
    expect(usableChannels(profile({ notification_pref: 'email', phone_verified: true }))).toEqual(['email']);
    expect(usableChannels(profile())).toEqual(['sms', 'email']);
  });
});
