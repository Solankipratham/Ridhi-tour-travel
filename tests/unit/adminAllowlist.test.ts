import { describe, expect, it } from 'vitest';
import { ADMIN_EMAILS, isAdminEmail } from '../../src/lib/constants';

describe('central administrator allowlist', () => {
  it('ships the temporary testing admin address by default', () => {
    expect(ADMIN_EMAILS).toContain('riddhitourandtravels1807@gmail.com');
  });

  it('accepts the address regardless of case or surrounding spaces', () => {
    expect(isAdminEmail('riddhitourandtravels1807@gmail.com')).toBe(true);
    expect(isAdminEmail('  RiddhiTourAndTravels1807@GMAIL.COM ')).toBe(true);
  });

  it('rejects empty, malformed and unlisted addresses', () => {
    expect(isAdminEmail('')).toBe(false);
    expect(isAdminEmail(null)).toBe(false);
    expect(isAdminEmail(undefined)).toBe(false);
    expect(isAdminEmail('not-an-email')).toBe(false);
    expect(isAdminEmail('someone@example.com')).toBe(false);
    expect(isAdminEmail('@gmail.com')).toBe(false);
    expect(isAdminEmail('solankipratham001@gmail.com')).toBe(false);
  });

  it('only exposes lower-cased, well-formed addresses (never a secret)', () => {
    expect(ADMIN_EMAILS.length).toBeGreaterThan(0);
    for (const email of ADMIN_EMAILS) {
      expect(email).toBe(email.toLowerCase());
      expect(email).toMatch(/^[^@\s]+@[^@\s]+\.[^@\s]+$/);
    }
  });
});
