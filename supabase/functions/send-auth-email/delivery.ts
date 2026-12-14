// ---------------------------------------------------------------------------
// send-auth-email/delivery.ts — PURE decision logic for the send-email hook.
//
// No Deno APIs, no network, no secrets: everything here is a deterministic
// function of the hook payload, which makes it directly unit-testable under
// Vitest. index.ts owns I/O (signature verification, Resend, logging) and
// delegates every decision to this module.
//
// Invariants enforced here:
//   * security notifications carry NO token and are sent to the address the
//     account actually uses
//   * invitations are delivered as a verify URL built from the token HASH
//   * magic-link sign-ins are delivered as the OTP Supabase generated
//   * OTP flows reject anything that is not a 6–8 digit code
// ---------------------------------------------------------------------------

import type { EmailLogType } from '../_shared/email-delivery.ts';
import type { EmailTemplateKey } from '../_shared/email-templates.ts';

export interface Delivery {
  to: string;
  /** One-time code. Empty for link-based flows and security notices. */
  otp: string;
  /** Pre-built verification URL for invitation flows. */
  link?: string;
  action: string;
  userId: string | null;
  name: string;
}

export type BuildDeliveriesInput = {
  action: string;
  currentEmail: string;
  newEmail: string;
  token: string;
  newToken: string;
  tokenHash: string;
  redirectTo: string;
  /** Origin of the verify endpoint, e.g. `https://<ref>.supabase.co/auth/v1/verify`. */
  verifyOrigin: string;
  userId: string | null;
  name: string;
};

export type BuildDeliveriesResult =
  | { ok: true; deliveries: Delivery[] }
  | { ok: false; code: 'missing_recipient' | 'missing_recipient_or_code' };

/**
 * Supabase Auth verify endpoint — mirrors the ConfirmationURL it would send.
 * Built from the token HASH only; the plaintext token never appears here.
 */
export function buildVerifyUrl(
  verifyOrigin: string,
  redirect: string,
  tokenHash: string,
  type: string,
): string {
  const base = verifyOrigin.replace(/\/$/, '');
  const params = new URLSearchParams({ token: tokenHash, type, redirect_to: redirect });
  return `${base}?${params.toString()}`;
}

/** Activity event recorded for each security notification action. */
export const SECURITY_ACTIVITY: Record<
  string,
  {
    event:
      | 'password_changed'
      | 'email_changed'
      | 'phone_changed'
      | 'identity_linked'
      | 'identity_unlinked'
      | 'mfa_factor_added'
      | 'mfa_factor_removed';
    title: string;
  }
> = {
  password_changed_notification: { event: 'password_changed', title: 'Password changed' },
  email_changed_notification: { event: 'email_changed', title: 'Email address changed' },
  phone_changed_notification: { event: 'phone_changed', title: 'Phone number changed' },
  identity_linked_notification: { event: 'identity_linked', title: 'Sign-in method linked' },
  identity_unlinked_notification: { event: 'identity_unlinked', title: 'Sign-in method removed' },
  mfa_factor_enrolled_notification: { event: 'mfa_factor_added', title: 'Verification method added' },
  mfa_factor_unenrolled_notification: { event: 'mfa_factor_removed', title: 'Verification method removed' },
};

/** Customer-facing copy for each security notification action. */
export const SECURITY_MESSAGES: Record<string, string> = {
  password_changed_notification: 'Your password was just changed.',
  email_changed_notification: 'Your email address was just changed.',
  phone_changed_notification: 'Your phone number was just changed.',
  identity_linked_notification: 'A new sign-in method was just linked to your account.',
  identity_unlinked_notification: 'A sign-in method was just removed from your account.',
  mfa_factor_enrolled_notification: 'A new verification method was just added to your account.',
  mfa_factor_unenrolled_notification: 'A verification method was just removed from your account.',
};

/**
 * Turn a verified hook payload into the list of messages to send.
 * Returns a machine-readable failure code instead of throwing so the caller
 * can map it straight to an HTTP response.
 */
export function buildDeliveries(input: BuildDeliveriesInput): BuildDeliveriesResult {
  const { action } = input;
  const currentEmail = input.currentEmail.trim().toLowerCase();
  const newEmail = input.newEmail.trim().toLowerCase();
  const token = input.token;
  const newToken = input.newToken;
  const tokenHash = input.tokenHash;
  const isSecurityNotice = action.endsWith('_notification');
  const isLinkFlow = action === 'invite';

  const deliveries: Delivery[] = [];

  if (isSecurityNotice) {
    // Security notifications carry NO token — only a fact to report.
    const recipient = currentEmail || newEmail;
    if (!recipient) return { ok: false, code: 'missing_recipient' };
    deliveries.push({ to: recipient, otp: '', action, userId: input.userId, name: input.name });
  } else if (isLinkFlow && tokenHash) {
    // Invitations are delivered as a URL built from the token hash.
    const recipient = currentEmail;
    if (!recipient) return { ok: false, code: 'missing_recipient_or_code' };
    deliveries.push({
      to: recipient,
      otp: '',
      link: buildVerifyUrl(input.verifyOrigin, input.redirectTo, tokenHash, action),
      action,
      userId: input.userId,
      name: input.name,
    });
  } else if (action === 'email_change' && newToken && newEmail && newEmail !== currentEmail) {
    // Secure Email Change generates two OTPs. Supabase documents the mapping
    // as token -> current email and token_new -> new email.
    if (currentEmail && token) {
      deliveries.push({ to: currentEmail, otp: token, action, userId: input.userId, name: input.name });
    }
    deliveries.push({ to: newEmail, otp: newToken, action, userId: input.userId, name: input.name });
  } else {
    const recipient = action === 'email_change' ? newEmail || currentEmail : currentEmail;
    if (!recipient || !/^\d{6,8}$/.test(token)) {
      return { ok: false, code: 'missing_recipient_or_code' };
    }
    deliveries.push({ to: recipient, otp: token, action, userId: input.userId, name: input.name });
  }

  if (deliveries.length === 0) return { ok: false, code: 'missing_recipient' };
  return { ok: true, deliveries };
}

export type AuthTemplateKey = Extract<
  EmailTemplateKey,
  'signup_otp' | 'password_reset' | 'security_alert' | 'invite' | 'magic_link' | 'email_change' | 'reauthentication'
>;

/** Map an action (+ whether a link was actually built) to template + log type. */
export function selectAuthTemplate(
  action: string,
  hasLink: boolean,
): { templateKey: AuthTemplateKey; emailType: EmailLogType } {
  const isSecurityNotice = action.endsWith('_notification');
  const isLinkFlow = hasLink && action === 'invite';

  if (isSecurityNotice) return { templateKey: 'security_alert', emailType: 'security_notification' };
  if (isLinkFlow) {
    return { templateKey: 'invite', emailType: 'invite' };
  }
  if (action === 'magiclink') return { templateKey: 'magic_link', emailType: 'magic_link' };
  if (action === 'recovery') return { templateKey: 'password_reset', emailType: 'password_reset' };
  if (action === 'email_change') return { templateKey: 'email_change', emailType: 'email_change' };
  if (action === 'reauthentication') return { templateKey: 'reauthentication', emailType: 'reauthentication' };
  return { templateKey: 'signup_otp', emailType: 'signup_otp' };
}

/** Message paragraph for a delivery (security notices use fixed copy). */
export function buildAuthMessage(action: string, flags: { security: boolean; link: boolean }): string | undefined {
  if (flags.security) {
    return SECURITY_MESSAGES[action] ?? 'A security-relevant change was made to your account.';
  }
  if (action === 'signup') return 'This code activates your Riddhi Tour & Travels account.';
  if (action === 'magiclink') return 'Enter this six-digit code on the sign-in screen to access your account.';
  if (action === 'recovery') return 'Enter this code on the password reset screen to choose a new password.';
  if (flags.link) return undefined;
  return `Use this code to complete the ${action.replaceAll('_', ' ')} request.`;
}
