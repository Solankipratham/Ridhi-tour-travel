// ---------------------------------------------------------------------------
// send-auth-email/delivery.ts — pure decision logic for the Supabase Auth
// send-email hook. These tests pin the security invariants:
//   * security notifications carry NO token
//   * invitation links are built from the token HASH only
//   * magic-link sign-ins deliver the six-digit OTP, never a URL
//   * email_change sends dual OTPs (current + new address)
//   * OTP flows reject anything that is not a 6–8 digit code
// ---------------------------------------------------------------------------
import { describe, it, expect } from 'vitest';
import {
  buildDeliveries,
  buildVerifyUrl,
  selectAuthTemplate,
  buildAuthMessage,
  SECURITY_ACTIVITY,
  SECURITY_MESSAGES,
  type BuildDeliveriesInput,
} from '../../supabase/functions/send-auth-email/delivery.ts';
import { renderEmail } from '../../supabase/functions/_shared/email-templates.ts';

const USER_ID = '3f1a5b7c-9d2e-4f6a-8b1c-2d3e4f5a6b7c';
const VERIFY_ORIGIN = 'https://oqcuvyytcgwkhzwbdcbd.supabase.co/auth/v1/verify';
const HASH = 'a'.repeat(64);

function base(overrides: Partial<BuildDeliveriesInput> = {}): BuildDeliveriesInput {
  return {
    action: 'signup',
    currentEmail: 'asha@example.com',
    newEmail: '',
    token: '123456',
    newToken: '',
    tokenHash: '',
    redirectTo: 'https://riddhitravels.in/verify-otp',
    verifyOrigin: VERIFY_ORIGIN,
    userId: USER_ID,
    name: 'Asha',
    ...overrides,
  };
}

describe('buildVerifyUrl', () => {
  it('builds a verify URL from the token hash with type + redirect', () => {
    const url = buildVerifyUrl(VERIFY_ORIGIN, 'https://riddhitravels.in/verify-otp', HASH, 'invite');
    expect(url).toBe(
      `${VERIFY_ORIGIN}?token=${HASH}&type=invite&redirect_to=https%3A%2F%2Friddhitravels.in%2Fverify-otp`,
    );
  });

  it('tolerates a trailing slash on the origin', () => {
    const url = buildVerifyUrl(`${VERIFY_ORIGIN}/`, 'https://x.test/', HASH, 'magiclink');
    expect(url.startsWith(`${VERIFY_ORIGIN}?`)).toBe(true);
    expect(url).toContain('type=magiclink');
  });

  it('never contains a plaintext token other than the hash passed in', () => {
    const url = buildVerifyUrl(VERIFY_ORIGIN, 'https://x.test/', HASH, 'invite');
    expect(url).toContain(`token=${HASH}`);
    expect(url).not.toContain('token=undefined');
  });
});

describe('buildDeliveries — OTP flows', () => {
  it('sends signup OTP to the current address', () => {
    const result = buildDeliveries(base({ action: 'signup' }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.deliveries).toHaveLength(1);
      expect(result.deliveries[0]!.to).toBe('asha@example.com');
      expect(result.deliveries[0]!.otp).toBe('123456');
      expect(result.deliveries[0]!.link).toBeUndefined();
    }
  });

  it('accepts 6, 7 and 8 digit codes', () => {
    for (const token of ['123456', '1234567', '12345678']) {
      const result = buildDeliveries(base({ token }));
      expect(result.ok).toBe(true);
    }
  });

  it('REJECTS non-numeric, short or long codes', () => {
    for (const token of ['12345', '123456789', 'abcdef', '12345a']) {
      const result = buildDeliveries(base({ token }));
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('missing_recipient_or_code');
    }
  });

  it('rejects a missing recipient', () => {
    const result = buildDeliveries(base({ currentEmail: '' }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('missing_recipient_or_code');
  });

  it('normalises recipient casing', () => {
    const result = buildDeliveries(base({ currentEmail: '  ASHA@Example.COM ' }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.deliveries[0]!.to).toBe('asha@example.com');
  });

  it('recovery uses the OTP path with the current address', () => {
    const result = buildDeliveries(base({ action: 'recovery' }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.deliveries[0]!.otp).toBe('123456');
  });

  it('reauthentication uses the OTP path with the current address', () => {
    const result = buildDeliveries(base({ action: 'reauthentication' }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.deliveries[0]!.otp).toBe('123456');
  });
});

describe('buildDeliveries — link flows (invite)', () => {
  it('invite with token_hash becomes a verify link, not an OTP', () => {
    const result = buildDeliveries(base({ action: 'invite', tokenHash: HASH, token: '' }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      const d = result.deliveries[0]!;
      expect(d.otp).toBe('');
      expect(d.link).toContain('type=invite');
      expect(d.link).toContain(`token=${HASH}`);
      expect(d.to).toBe('asha@example.com');
    }
  });

  it('magiclink with token_hash still delivers the generated OTP, not a verify link', () => {
    const result = buildDeliveries(base({ action: 'magiclink', tokenHash: HASH, token: '654321' }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.deliveries[0]!.link).toBeUndefined();
      expect(result.deliveries[0]!.otp).toBe('654321');
    }
  });

  it('rejects magiclink without an OTP instead of silently sending a clickable link', () => {
    const result = buildDeliveries(base({ action: 'magiclink', tokenHash: HASH, token: '' }));
    expect(result).toEqual({ ok: false, code: 'missing_recipient_or_code' });
  });

  it('invite without recipient fails', () => {
    const result = buildDeliveries(
      base({ action: 'invite', currentEmail: '', tokenHash: HASH }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('missing_recipient_or_code');
  });
});

describe('buildDeliveries — email_change (dual OTP)', () => {
  const dual = {
    action: 'email_change',
    currentEmail: 'old@example.com',
    newEmail: 'new@example.com',
    token: '111111',
    newToken: '222222',
  };

  it('sends token to the current address and token_new to the new address', () => {
    const result = buildDeliveries(base(dual));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.deliveries).toHaveLength(2);
      expect(result.deliveries[0]!.to).toBe('old@example.com');
      expect(result.deliveries[0]!.otp).toBe('111111');
      expect(result.deliveries[1]!.to).toBe('new@example.com');
      expect(result.deliveries[1]!.otp).toBe('222222');
    }
  });

  it('sends only to the new address when the current one is empty', () => {
    const result = buildDeliveries(base({ ...dual, currentEmail: '', token: '' }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.deliveries).toHaveLength(1);
      expect(result.deliveries[0]!.to).toBe('new@example.com');
      expect(result.deliveries[0]!.otp).toBe('222222');
    }
  });

  it('falls back to a single delivery when newToken is missing', () => {
    const result = buildDeliveries(base({ ...dual, newToken: '' }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.deliveries).toHaveLength(1);
      expect(result.deliveries[0]!.to).toBe('new@example.com');
    }
  });
});

describe('buildDeliveries — security notifications (token-less)', () => {
  const actions = [
    'password_changed_notification',
    'email_changed_notification',
    'phone_changed_notification',
    'identity_linked_notification',
    'identity_unlinked_notification',
    'mfa_factor_enrolled_notification',
    'mfa_factor_unenrolled_notification',
  ];

  it('every security action produces a delivery with NO token', () => {
    for (const action of actions) {
      const result = buildDeliveries(base({ action, token: '', tokenHash: '' }));
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.deliveries).toHaveLength(1);
        expect(result.deliveries[0]!.otp).toBe('');
        expect(result.deliveries[0]!.link).toBeUndefined();
        expect(result.deliveries[0]!.to).toBe('asha@example.com');
      }
    }
  });

  it('falls back to the new email when the current one is empty', () => {
    const result = buildDeliveries(
      base({
        action: 'email_changed_notification',
        currentEmail: '',
        newEmail: 'new@example.com',
        token: '',
      }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.deliveries[0]!.to).toBe('new@example.com');
  });

  it('fails when no recipient address exists at all', () => {
    const result = buildDeliveries(
      base({ action: 'password_changed_notification', currentEmail: '', newEmail: '' }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('missing_recipient');
  });

  it('has an activity mapping and copy for all seven actions', () => {
    for (const action of actions) {
      expect(SECURITY_ACTIVITY[action]).toBeDefined();
      expect(SECURITY_MESSAGES[action]).toBeTruthy();
    }
  });
});

describe('selectAuthTemplate', () => {
  it('maps security notices to the security_alert template', () => {
    expect(selectAuthTemplate('password_changed_notification', false)).toEqual({
      templateKey: 'security_alert',
      emailType: 'security_notification',
    });
  });

  it('maps invitations to links and magiclink sign-ins to the OTP template', () => {
    expect(selectAuthTemplate('invite', true)).toEqual({
      templateKey: 'invite',
      emailType: 'invite',
    });
    expect(selectAuthTemplate('magiclink', false)).toEqual({
      templateKey: 'magic_link',
      emailType: 'magic_link',
    });
    expect(selectAuthTemplate('magiclink', true)).toEqual({
      templateKey: 'magic_link',
      emailType: 'magic_link',
    });
  });

  it('maps OTP-only flows to their dedicated templates', () => {
    expect(selectAuthTemplate('recovery', false)).toEqual({
      templateKey: 'password_reset',
      emailType: 'password_reset',
    });
    expect(selectAuthTemplate('email_change', false)).toEqual({
      templateKey: 'email_change',
      emailType: 'email_change',
    });
    expect(selectAuthTemplate('reauthentication', false)).toEqual({
      templateKey: 'reauthentication',
      emailType: 'reauthentication',
    });
  });

  it('falls back to signup_otp for signup and plain email', () => {
    expect(selectAuthTemplate('signup', false)).toEqual({
      templateKey: 'signup_otp',
      emailType: 'signup_otp',
    });
    expect(selectAuthTemplate('email', false)).toEqual({
      templateKey: 'signup_otp',
      emailType: 'signup_otp',
    });
  });

  it('keeps invitations without a link on the fallback OTP template', () => {
    expect(selectAuthTemplate('invite', false).templateKey).toBe('signup_otp');
  });
});

describe('magiclink email template', () => {
  it('renders Supabase’s OTP as a sign-in code without a clickable sign-in link', () => {
    const rendered = renderEmail('magic_link', {
      otp: '654321',
      message: buildAuthMessage('magiclink', { security: false, link: false }),
      siteUrl: 'https://riddhitravels.in',
    });

    expect(rendered.subject).toContain('sign-in code');
    expect(rendered.text).toContain('654321');
    expect(rendered.text).toContain('six-digit code');
    expect(rendered.html).toContain('654321');
    expect(rendered.html).not.toContain('Your sign-in link');
    expect(rendered.html).not.toContain('href="https://riddhitravels.in/login"');
  });
});

describe('buildAuthMessage', () => {
  it('uses fixed copy for security notices', () => {
    expect(
      buildAuthMessage('password_changed_notification', { security: true, link: false }),
    ).toBe(SECURITY_MESSAGES.password_changed_notification);
    expect(buildAuthMessage('unknown_notification', { security: true, link: false })).toContain(
      'security-relevant change',
    );
  });

  it('uses action-specific copy for OTP flows', () => {
    expect(buildAuthMessage('signup', { security: false, link: false })).toContain('activates');
    expect(buildAuthMessage('magiclink', { security: false, link: false })).toContain('six-digit code');
    expect(buildAuthMessage('recovery', { security: false, link: false })).toContain(
      'password reset',
    );
    expect(buildAuthMessage('email_change', { security: false, link: false })).toContain(
      'email change',
    );
  });

  it('returns undefined for invitation links (the CTA carries the message)', () => {
    expect(buildAuthMessage('invite', { security: false, link: true })).toBeUndefined();
  });
});
