// ---------------------------------------------------------------------------
// auth-email-templates.mjs — branded Supabase Auth dashboard templates.
//
// 6 authentication emails : confirm signup, magic link/OTP, invite,
//                           change email, reset password, reauthentication
// 7 security notifications: password changed, email changed, phone changed,
//                           sign-in method linked/unlinked,
//                           verification method added/removed
//
// Design system mirrors supabase/functions/_shared/email-templates.ts:
// navy #0a1729 header with the real logo on a white chip, gold #c9962f
// accents, white card on #f3f6fb. Everything is inline-styled and
// table-based so Gmail, Outlook and mobile render identically.
//
// The logo is served from the live site over HTTPS (public file) — emails
// never embed local assets and degrade to the brand wordmark if blocked.
//
// Go template variables ({{ .Token }}, {{ .ConfirmationURL }}, ...) are
// preserved VERBATIM: Supabase Auth renders them at send time. Never put a
// real token, OTP or secret in these strings.
// ---------------------------------------------------------------------------

const LOGO_URL = 'https://riddhitravels.in/RIddhi-tour-travel.png';
const LOGO_ALT = 'Riddhi Tour & Travels';

/** Shared branded shell — one design across all 13 templates. */
function shell(eyebrow, heading, inner, preheader) {
  const hidden = preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all">${String(preheader).replace(/&/g, '&amp;')}</div>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${heading}</title>
</head>
<body style="margin:0;padding:0;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#0a1729">
${hidden}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6fb;padding:28px 0">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e2e8f2;border-radius:14px;overflow:hidden">
  <tr><td style="background:#0a1729;padding:20px 28px">
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%"><tr>
      <td style="vertical-align:middle;padding-right:12px">
        <img src="${LOGO_URL}" alt="${LOGO_ALT}" width="46" height="46" style="display:block;width:46px;height:46px;border-radius:10px;object-fit:contain;background:#ffffff">
      </td>
      <td style="vertical-align:middle">
        <span style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:.2px">Riddhi Tour &amp; Travels</span><br>
        <span style="color:#c9962f;font-size:11px;letter-spacing:1.4px">RIDDHITRAVELS.IN</span>
      </td>
    </tr></table>
  </td></tr>
  <tr><td style="height:4px;background:#c9962f"></td></tr>
  <tr><td style="padding:34px 34px 30px">
    <p style="margin:0 0 10px;color:#c9962f;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase">${eyebrow}</p>
    <h1 style="margin:0 0 18px;color:#0a1729;font-size:27px;line-height:1.25;font-weight:700">${heading}</h1>
    ${inner}
  </td></tr>
  <tr><td style="background:#f7f9fc;padding:20px 28px;border-top:1px solid #e8edf5">
    <p style="margin:0 0 6px;color:#5b7295;font-size:12px">Need help? Visit <a href="{{ .SiteURL }}/contact" style="color:#a8791f;text-decoration:none">riddhitravels.in/contact</a> and our team will assist you.</p>
    <p style="margin:0;color:#8aa5cb;font-size:11px">&copy; 2026 Riddhi Tour &amp; Travels. This is a transactional message related to your account. Please do not share it.</p>
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** Six-digit one-time code block used by every OTP email. */
const otpBlock = `<p style="margin:24px 0;text-align:center">
  <span style="display:inline-block;padding:16px 28px;border-radius:10px;background:#0a1729;color:#ffffff;font-family:'Courier New',Courier,monospace;font-size:30px;font-weight:700;letter-spacing:8px">{{ .Token }}</span>
</p>`;

/** Bulletproof call-to-action button (link-based flows only). */
function button(label, href) {
  return `<p style="margin:26px 0;text-align:center">
    <a href="${href}" style="display:inline-block;padding:14px 30px;border-radius:8px;background:#0a1729;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none">${label}</a>
  </p>`;
}

const paragraph = (text) => `<p style="margin:0 0 14px;color:#33475f;font-size:15px;line-height:1.6">${text}</p>`;

/** Soft amber warning box for "if this wasn't you" notices. */
const securityNote = (text) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 0;border:1px solid #f2d9a4;border-radius:10px;background:#fdf7ea"><tr><td style="padding:14px 16px">
  <p style="margin:0;color:#7a5a17;font-size:13px;line-height:1.6">${text}</p>
</td></tr></table>`;

const metaLine = (text) => `<p style="margin:18px 0 0;color:#8aa5cb;font-size:12px;line-height:1.5">${text}</p>`;

// ---------------------------------------------------------------------------
// 1–6: authentication emails
// ---------------------------------------------------------------------------

/** 1. Confirm signup (type `signup`) — OTP first, exactly as the UI expects. */
const confirmation = shell(
  'Verify your email',
  'Your verification code',
  `${paragraph('Welcome to Riddhi Tour &amp; Travels! Use the one-time code below to finish creating your account.')}
   ${otpBlock}
   ${paragraph('Enter this code on the verification screen. It expires in a few minutes and can only be used once.')}
   ${securityNote('If you did not create this account, you can safely ignore this email — no account will be activated without this code.')}`,
  'Your Riddhi Tour & Travels verification code',
);

/** 2. Magic link / OTP login (type `email`) — OTP only (never link-only). */
const magicLink = shell(
  'Sign in',
  'Your sign-in code',
  `${paragraph('Use the one-time code below to sign in to your Riddhi Tour &amp; Travels account.')}
   ${otpBlock}
   ${paragraph('Enter this code on the sign-in screen. It expires in a few minutes and can only be used once.')}
   ${securityNote('If you did not request this code, you can safely ignore this email — nobody can sign in without it.')}`,
  'Your Riddhi Tour & Travels sign-in code',
);

/** 3. Invite user — link-based; the invitee lands on /accept-invitation. */
const invite = shell(
  'Invitation',
  'Accept your invitation',
  `${paragraph('An administrator has invited you to join Riddhi Tour &amp; Travels. Use the button below to accept the invitation and set up your own password.')}
   ${button('Accept invitation', '{{ .ConfirmationURL }}')}
   ${paragraph('The link is single-use and expires shortly. Roles are assigned server-side after you join.')}
   ${securityNote('If you were not expecting this invitation, you can safely ignore this email.')}`,
  'You have been invited to Riddhi Tour & Travels',
);

/** 4. Change email address (type `email_change`) — dual OTP, secure change on. */
const emailChange = shell(
  'Email verification',
  'Confirm your new email',
  `${paragraph('Use the one-time code below to confirm your new email address for Riddhi Tour &amp; Travels. It was sent to {{ .NewEmail }}.')}
   ${otpBlock}
   ${paragraph('For your safety, a second code is also sent to your current address before the change is final.')}
   ${securityNote('If you did not request this change, do not share this code and contact our support team immediately.')}`,
  'Confirm your new Riddhi Tour & Travels email address',
);

/** 5. Reset password (type `recovery`) — OTP for the site, link for the admin panel. */
const recovery = shell(
  'Account recovery',
  'Reset your password',
  `${paragraph('We received a request to reset your Riddhi Tour &amp; Travels password. Use the one-time code below to choose a new one.')}
   ${otpBlock}
   ${paragraph('Enter the code on the password reset screen after requesting it, then choose a new password of at least 8 characters.')}
   <p style="margin:0 0 14px;color:#33475f;font-size:15px;line-height:1.6">Alternatively, continue with the secure reset link: {{ .ConfirmationURL }}</p>
   ${securityNote('If you did not request this reset, you can safely ignore this email — your password stays unchanged.')}`,
  'Reset your Riddhi Tour & Travels password',
);

/** 6. Reauthentication — fresh code before a sensitive account change. */
const reauthentication = shell(
  'Account security',
  'Verify it is you',
  `${paragraph('Use the one-time code below to confirm it is you before making this sensitive account change.')}
   ${otpBlock}
   ${paragraph('Enter this code on the security screen. It expires in a few minutes and can only be used once.')}
   ${securityNote('If you did not request this code, you can safely ignore this email and no change will be made.')}`,
  'Your Riddhi Tour & Travels verification code',
);

// ---------------------------------------------------------------------------
// 7–13: security notification emails (token-less — facts only)
// ---------------------------------------------------------------------------

const passwordChanged = shell(
  'Account security',
  'Your password was changed',
  `${paragraph('The password for your Riddhi Tour &amp; Travels account was just changed.')}
   ${securityNote('If this was not you, reset your password immediately from the website and contact our support team. We never store passwords in plain text.')}`,
  'Your Riddhi Tour & Travels password was changed',
);

const emailChanged = shell(
  'Account security',
  'Your email address was changed',
  `${paragraph('The email address for your Riddhi Tour &amp; Travels account was changed from <strong style="color:#0a1729">{{ .OldEmail }}</strong> to <strong style="color:#0a1729">{{ .Email }}</strong>. Sign-in and booking updates now follow the new address.')}
   ${securityNote('If this was not you, contact our support team immediately — your account access may have been compromised.')}`,
  'Your Riddhi Tour & Travels email address was changed',
);

const phoneChanged = shell(
  'Account security',
  'Your phone number was changed',
  `${paragraph('The phone number for your Riddhi Tour &amp; Travels account was changed from <strong style="color:#0a1729">{{ .OldPhone }}</strong> to <strong style="color:#0a1729">{{ .Phone }}</strong>. Booking updates sent by SMS will now go to the new number.')}
   ${securityNote('If this was not you, contact our support team immediately — your account access may have been compromised.')}`,
  'Your Riddhi Tour & Travels phone number was changed',
);

const identityLinked = shell(
  'Account security',
  'A sign-in method was linked',
  `${paragraph('Your <strong style="color:#0a1729">{{ .Provider }}</strong> account was linked as a sign-in method for <strong style="color:#0a1729">{{ .Email }}</strong>. You can now use it to sign in alongside your existing methods.')}
   ${securityNote('If this was not you, contact our support team immediately and remove the method from Account settings.')}`,
  'A sign-in method was linked to your Riddhi account',
);

const identityUnlinked = shell(
  'Account security',
  'A sign-in method was removed',
  `${paragraph('Your <strong style="color:#0a1729">{{ .Provider }}</strong> account was removed as a sign-in method for <strong style="color:#0a1729">{{ .Email }}</strong>. You can no longer sign in with it.')}
   ${securityNote('If this was not you, contact our support team immediately — you may need to re-secure your account.')}`,
  'A sign-in method was removed from your Riddhi account',
);

const mfaEnrolled = shell(
  'Account security',
  'A verification method was added',
  `${paragraph('Sign-in verification method <strong style="color:#0a1729">{{ .FactorType }}</strong> was added to your Riddhi Tour &amp; Travels account. You may be asked for it the next time you sign in.')}
   ${securityNote('If this was not you, contact our support team immediately and remove the method from Account settings.')}`,
  'A verification method was added to your Riddhi account',
);

const mfaUnenrolled = shell(
  'Account security',
  'A verification method was removed',
  `${paragraph('Sign-in verification method <strong style="color:#0a1729">{{ .FactorType }}</strong> was removed from your Riddhi Tour &amp; Travels account. Your account is now protected by fewer verification methods.')}
   ${securityNote('If this was not you, contact our support team immediately — re-add the method to restore protection.')}`,
  'A verification method was removed from your Riddhi account',
);

// ---------------------------------------------------------------------------
// Payload — exact Management API keys for PATCH /v1/projects/{ref}/config/auth
// (see https://supabase.com/docs/guides/auth/auth-email-templates)
// ---------------------------------------------------------------------------

/**
 * Full PATCH body: 6 auth subjects/bodies + 7 security subjects/bodies with
 * every security notification enabled.
 * @returns {Record<string, string | boolean>}
 */
export function buildAuthTemplatePayload() {
  return {
    // 1. Confirm signup
    mailer_subjects_confirmation: '{{ .Token }} is your Riddhi Tour & Travels verification code',
    mailer_templates_confirmation_content: confirmation,

    // 2. Magic link / OTP
    mailer_subjects_magic_link: '{{ .Token }} is your Riddhi Tour & Travels sign-in code',
    mailer_templates_magic_link_content: magicLink,

    // 3. Invite user
    mailer_subjects_invite: "You've been invited to Riddhi Tour & Travels",
    mailer_templates_invite_content: invite,

    // 4. Change email address
    mailer_subjects_email_change: 'Confirm your new Riddhi Tour & Travels email',
    mailer_templates_email_change_content: emailChange,

    // 5. Reset password (recovery)
    mailer_subjects_recovery: 'Reset your Riddhi Tour & Travels password',
    mailer_templates_recovery_content: recovery,

    // 6. Reauthentication
    mailer_subjects_reauthentication: '{{ .Token }} is your Riddhi Tour & Travels verification code',
    mailer_templates_reauthentication_content: reauthentication,

    // 7. Password changed notification
    mailer_notifications_password_changed_enabled: true,
    mailer_subjects_password_changed_notification: 'Your Riddhi Tour & Travels password was changed',
    mailer_templates_password_changed_notification_content: passwordChanged,

    // 8. Email address changed notification
    mailer_notifications_email_changed_enabled: true,
    mailer_subjects_email_changed_notification: 'Your Riddhi Tour & Travels email address was changed',
    mailer_templates_email_changed_notification_content: emailChanged,

    // 9. Phone number changed notification
    mailer_notifications_phone_changed_enabled: true,
    mailer_subjects_phone_changed_notification: 'Your Riddhi Tour & Travels phone number was changed',
    mailer_templates_phone_changed_notification_content: phoneChanged,

    // 10. Sign-in method linked notification
    mailer_notifications_identity_linked_enabled: true,
    mailer_subjects_identity_linked_notification: 'A sign-in method was linked to your Riddhi account',
    mailer_templates_identity_linked_notification_content: identityLinked,

    // 11. Sign-in method removed notification
    mailer_notifications_identity_unlinked_enabled: true,
    mailer_subjects_identity_unlinked_notification: 'A sign-in method was removed from your Riddhi account',
    mailer_templates_identity_unlinked_notification_content: identityUnlinked,

    // 12. Verification method added notification
    mailer_notifications_mfa_factor_enrolled_enabled: true,
    mailer_subjects_mfa_factor_enrolled_notification: 'A verification method was added to your Riddhi account',
    mailer_templates_mfa_factor_enrolled_notification_content: mfaEnrolled,

    // 13. Verification method removed notification
    mailer_notifications_mfa_factor_unenrolled_enabled: true,
    mailer_subjects_mfa_factor_unenrolled_notification: 'A verification method was removed from your Riddhi account',
    mailer_templates_mfa_factor_unenrolled_notification_content: mfaUnenrolled,
  };
}

/** Human-readable inventory used by the apply script's dry-run output. */
export const TEMPLATE_INVENTORY = [
  '1. Confirm signup            (confirmation)',
  '2. Magic link / OTP          (magic_link)',
  '3. Invite user               (invite)',
  '4. Change email address      (email_change)',
  '5. Reset password            (recovery)',
  '6. Reauthentication          (reauthentication)',
  '7. Password changed          (password_changed_notification)',
  '8. Email changed             (email_changed_notification)',
  '9. Phone changed             (phone_changed_notification)',
  '10. Sign-in linked           (identity_linked_notification)',
  '11. Sign-in unlinked         (identity_unlinked_notification)',
  '12. Verification added       (mfa_factor_enrolled_notification)',
  '13. Verification removed     (mfa_factor_unenrolled_notification)',
];
