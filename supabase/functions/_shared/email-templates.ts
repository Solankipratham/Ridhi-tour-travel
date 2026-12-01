// ---------------------------------------------------------------------------
// _shared/email-templates.ts
// One branded, email-safe template system for every transactional message.
// No images are embedded; the layout is table-based with inline styles and a
// small media query so it renders consistently in Gmail, Outlook and mobile.
// Every interpolated value is escaped and every URL is scheme-checked.
// ---------------------------------------------------------------------------

export type EmailTemplateKey =
  | 'signup_otp'
  | 'welcome'
  | 'password_reset'
  | 'security_alert'
  | 'invite'
  | 'magic_link'
  | 'email_change'
  | 'reauthentication'
  | 'booking_request_received'
  | 'booking_received'
  | 'booking_confirmed'
  | 'booking_updated'
  | 'booking_cancelled'
  | 'enquiry_received'
  | 'enquiry_reply'
  | 'invoice'
  | 'trip_reminder'
  | 'admin_new_user'
  | 'admin_new_booking'
  | 'admin_new_enquiry'
  | 'admin_new_review';

export interface EmailLine {
  label: string;
  value: string;
}

export interface EmailTemplateData {
  /** Recipient display name. Never an email address or identifier. */
  name?: string;
  /** Override the spec heading when a caller needs event-specific copy. */
  heading?: string;
  /** Main message paragraph. */
  message?: string;
  /** One-time code. Only used by OTP templates and never logged. */
  otp?: string;
  /** Expiry copy shown below an OTP. */
  otpExpiresIn?: string;
  lines?: EmailLine[];
  cta?: { label: string; href: string };
  supportEmail?: string;
  siteUrl?: string;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escape untrusted strings before placing them in HTML email templates. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

const BRAND = 'Riddhi Tour & Travels';
const BRAND_DOMAIN = 'riddhitravels.in';
const NAVY = '#0a1729';
const GOLD = '#c9962f';
/**
 * Live logo served over HTTPS from the production site. Emails never embed
 * local assets; a missing/blocked image degrades to the brand wordmark
 * rendered as text, so the header never renders as a broken image.
 */
const LOGO_URL = 'https://riddhitravels.in/RIddhi-tour-travel.png';
const LOGO_ALT = BRAND;

interface TemplateSpec {
  subject: string;
  eyebrow: string;
  heading: string;
  intro: string;
  message?: string;
  showOtp?: boolean;
  otpExpiresIn?: string;
  sectionTitle?: string;
  cta?: { label: string; path: string };
  closing?: string;
}

const SPECS: Record<EmailTemplateKey, TemplateSpec> = {
  signup_otp: {
    subject: 'Verify your email address',
    eyebrow: 'Email verification',
    heading: 'Your verification code',
    intro: 'Welcome to Riddhi Tour & Travels. Use the code below to confirm your email address and activate your account.',
    showOtp: true,
    otpExpiresIn: '5 minutes',
    closing: 'If you did not create this account, you can safely ignore this email.',
  },
  welcome: {
    subject: 'Welcome to Riddhi Tour & Travels',
    eyebrow: 'Account activated',
    heading: 'Your journey starts here',
    intro: 'Your email is verified and your account is ready. You can now book tours, manage trips and track payments from your account.',
    cta: { label: 'Explore your account', path: '/account' },
    closing: 'We are delighted to have you travelling with us.',
  },
  password_reset: {
    subject: 'Reset your Riddhi Tour & Travels password',
    eyebrow: 'Account security',
    heading: 'Reset your password',
    intro: 'We received a request to reset your password. Use the code below to complete the reset on the verification screen.',
    showOtp: true,
    otpExpiresIn: '5 minutes',
    closing: 'If you did not request a password reset, no action is needed. Your password remains unchanged.',
  },
  security_alert: {
    subject: 'Security notice for your Riddhi Tour & Travels account',
    eyebrow: 'Account security',
    heading: 'A change was made to your account',
    intro: 'For your safety, we are letting you know about a recent change to your account.',
    closing: 'If this was not you, please contact our support team immediately.',
  },
  invite: {
    subject: 'You have been invited to Riddhi Tour & Travels',
    eyebrow: 'Invitation',
    heading: 'Accept your invitation',
    intro: 'An administrator has invited you to join Riddhi Tour & Travels. Use the button below to accept the invitation and set up your password.',
    cta: { label: 'Accept invitation', path: '/accept-invitation' },
    closing: 'If you were not expecting this invitation, you can safely ignore this email.',
  },
  magic_link: {
    subject: 'Your secure sign-in link',
    eyebrow: 'Sign in',
    heading: 'Your sign-in link',
    intro: 'Use the button below to sign in to your Riddhi Tour & Travels account. This link expires shortly and can only be used once.',
    cta: { label: 'Sign in securely', path: '/login' },
    closing: 'If you did not request this link, you can safely ignore this email.',
  },
  email_change: {
    subject: 'Confirm your new email address',
    eyebrow: 'Email verification',
    heading: 'Confirm your new email',
    intro: 'Use the code below to confirm your new email address for Riddhi Tour & Travels.',
    showOtp: true,
    otpExpiresIn: '5 minutes',
    closing: 'If you did not request this change, please contact our support team immediately.',
  },
  reauthentication: {
    subject: 'Your identity verification code',
    eyebrow: 'Account security',
    heading: 'Verify it is you',
    intro: 'Use the code below to confirm it is you before making this sensitive account change.',
    showOtp: true,
    otpExpiresIn: '5 minutes',
    closing: 'If you did not request this code, you can safely ignore this email.',
  },
  booking_request_received: {
    subject: 'We received your booking request',
    eyebrow: 'Booking request',
    heading: 'Your request is with us',
    intro: 'Thank you for choosing Riddhi Tour & Travels. Our team has received your booking request and will review the details shortly.',
    sectionTitle: 'Request details',
    cta: { label: 'View booking', path: '/account/bookings' },
    closing: 'You will receive another email when your booking is confirmed.',
  },
  booking_received: {
    subject: 'We received your booking request',
    eyebrow: 'Booking request',
    heading: 'Your request is with us',
    intro: 'Thank you for choosing Riddhi Tour & Travels. Our team has received your booking request and will review the details shortly.',
    sectionTitle: 'Request details',
    cta: { label: 'View booking', path: '/account/bookings' },
    closing: 'You will receive another email when your booking is confirmed.',
  },
  booking_confirmed: {
    subject: 'Your booking is confirmed',
    eyebrow: 'Booking confirmed',
    heading: 'Your trip is confirmed',
    intro: 'Great news — your booking with Riddhi Tour & Travels is confirmed. Keep your reference handy for future correspondence.',
    sectionTitle: 'Booking details',
    cta: { label: 'View booking', path: '/account/bookings' },
    closing: 'We look forward to welcoming you on board.',
  },
  booking_updated: {
    subject: 'Your booking has been updated',
    eyebrow: 'Booking update',
    heading: 'Your booking details changed',
    intro: 'There is an update to your booking with Riddhi Tour & Travels. Please review the latest details below.',
    sectionTitle: 'Updated details',
    cta: { label: 'View booking', path: '/account/bookings' },
  },
  booking_cancelled: {
    subject: 'Your booking has been cancelled',
    eyebrow: 'Booking cancelled',
    heading: 'Your booking was cancelled',
    intro: 'Your booking with Riddhi Tour & Travels has been cancelled. Any applicable refund will follow our cancellation and refund policy.',
    sectionTitle: 'Cancellation details',
    cta: { label: 'View booking', path: '/account/bookings' },
    closing: 'If you need help with this cancellation, simply reply to this email.',
  },
  enquiry_received: {
    subject: 'We received your enquiry',
    eyebrow: 'Enquiry received',
    heading: 'Thanks for reaching out',
    intro: 'Your enquiry has reached the Riddhi Tour & Travels team. We usually respond within one business day.',
    sectionTitle: 'Your enquiry',
    closing: 'For anything urgent, reply to this email or call us using the details on our website.',
  },
  enquiry_reply: {
    subject: 'A reply to your Riddhi Tour & Travels enquiry',
    eyebrow: 'Enquiry reply',
    heading: 'We replied to your enquiry',
    intro: 'Our team has replied to the enquiry you sent to Riddhi Tour & Travels.',
    sectionTitle: 'Our reply',
    cta: { label: 'Visit our website', path: '/' },
  },
  invoice: {
    subject: 'Your Riddhi Tour & Travels invoice',
    eyebrow: 'Invoice',
    heading: 'Your invoice is ready',
    intro: 'Your invoice for the recent booking is available. Please keep it for your records.',
    sectionTitle: 'Invoice details',
    cta: { label: 'View payments', path: '/account/payments' },
  },
  trip_reminder: {
    subject: 'Upcoming trip reminder',
    eyebrow: 'Trip reminder',
    heading: 'Your trip is coming up',
    intro: 'This is a friendly reminder about your upcoming trip with Riddhi Tour & Travels.',
    sectionTitle: 'Trip details',
    cta: { label: 'View trip', path: '/account/upcoming' },
    closing: 'Please keep your booking reference ready at pickup.',
  },
  admin_new_user: {
    subject: 'New customer registered',
    eyebrow: 'Admin alert',
    heading: 'A new customer joined',
    intro: 'A new account was created on the Riddhi Tour & Travels website.',
    sectionTitle: 'Account details',
    cta: { label: 'Open admin panel', path: '/admin/customers' },
  },
  admin_new_booking: {
    subject: 'New booking request received',
    eyebrow: 'Admin alert',
    heading: 'A new booking needs review',
    intro: 'A customer submitted a new booking request on the Riddhi Tour & Travels website.',
    sectionTitle: 'Booking details',
    cta: { label: 'Open admin panel', path: '/admin/bookings' },
  },
  admin_new_enquiry: {
    subject: 'New website enquiry received',
    eyebrow: 'Admin alert',
    heading: 'A new enquiry needs a reply',
    intro: 'A visitor submitted an enquiry on the Riddhi Tour & Travels website.',
    sectionTitle: 'Enquiry details',
    cta: { label: 'Open admin panel', path: '/admin/enquiries' },
  },
  admin_new_review: {
    subject: 'New review awaiting moderation',
    eyebrow: 'Admin alert',
    heading: 'A new review is waiting',
    intro: 'A customer submitted a review on the Riddhi Tour & Travels website and it is pending approval.',
    sectionTitle: 'Review details',
    cta: { label: 'Moderate review', path: '/admin/reviews' },
  },
};

function firstName(name: string | undefined): string {
  const clean = String(name ?? '').trim().split(/\s+/)[0] ?? '';
  return /^[A-Za-z][A-Za-z'.-]{1,60}$/.test(clean) ? clean : '';
}

function safeUrl(value: string | undefined, siteUrl: string | undefined): string | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  try {
    const url = new URL(raw, siteUrl || undefined);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function siteUrlOrDefault(value: string | undefined): string {
  const raw = String(value ?? '').trim().replace(/\/$/, '');
  if (!raw) return '';
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString().replace(/\/$/, '') : '';
  } catch {
    return '';
  }
}

function detailsTable(lines: EmailLine[]): string {
  if (lines.length === 0) return '';
  const rows = lines
    .filter((line) => line && typeof line.label === 'string' && typeof line.value === 'string')
    .slice(0, 12)
    .map(
      (line) =>
        `<tr><td style="padding:9px 0;color:#5b739c;font-size:13px;vertical-align:top">${escapeHtml(line.label)}</td>` +
        `<td style="padding:9px 0;color:${NAVY};font-size:14px;font-weight:700;text-align:right;vertical-align:top;word-break:break-word">${escapeHtml(line.value)}</td></tr>`,
    )
    .join('');
  if (!rows) return '';
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;border-top:1px solid #e4eaf3;border-bottom:1px solid #e4eaf3">${rows}</table>`;
}

function ctaButton(href: string | null, label: string): string {
  if (!href) return '';
  return `<p style="margin:26px 0 0"><a href="${escapeHtml(href)}" style="display:inline-block;background:${GOLD};color:${NAVY};padding:13px 26px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px">${escapeHtml(label)}</a></p>`;
}

function shell(eyebrow: string, heading: string, htmlBody: string, supportEmail: string): string {
  const year = new Date().getFullYear();
  const support = supportEmail
    ? `<p style="margin:0;color:#8aa5cb;font-size:12px">Need help? Write to <a href="mailto:${escapeHtml(supportEmail)}" style="color:${GOLD};text-decoration:none">${escapeHtml(supportEmail)}</a></p>`
    : '';
  // The logo sits on the navy header. If the image is blocked, alt text on a
  // transparent background keeps the header readable instead of showing a
  // broken-image icon.
  const logo = `<img src="${escapeHtml(LOGO_URL)}" alt="${escapeHtml(LOGO_ALT)}" width="46" height="46" style="display:block;width:46px;height:46px;border-radius:10px;object-fit:contain;background:#ffffff" />`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(heading)}</title><style>@media only screen and (max-width:620px){.rtt-wrap{padding:12px 0!important}.rtt-card{border-radius:0!important}.rtt-pad{padding:22px 20px!important}.rtt-h1{font-size:22px!important}.rtt-btn{display:block!important;text-align:center!important}}</style></head><body style="margin:0;padding:0;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:${NAVY}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="rtt-wrap" style="background:#f3f6fb;padding:28px 0">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" class="rtt-card" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e2e8f2;border-radius:14px;overflow:hidden">
        <tr><td style="background:${NAVY};padding:20px 28px">
          <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%">
            <tr>
              <td style="vertical-align:middle;padding-right:12px">${logo}</td>
              <td style="vertical-align:middle">
                <span style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:.2px">${BRAND}</span><br>
                <span style="color:${GOLD};font-size:11px;letter-spacing:1.4px">${BRAND_DOMAIN.toUpperCase()}</span>
              </td>
            </tr>
          </table>
        </td></tr>
        <tr><td style="height:4px;background:linear-gradient(90deg,${GOLD},#f0d79a,${GOLD})"></td></tr>
        <tr><td class="rtt-pad" style="padding:34px 34px 30px">
          <p style="margin:0 0 10px;color:${GOLD};font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase">${escapeHtml(eyebrow)}</p>
          <h1 class="rtt-h1" style="margin:0 0 18px;color:${NAVY};font-size:27px;line-height:1.25">${escapeHtml(heading)}</h1>
          ${htmlBody}
        </td></tr>
        <tr><td style="background:#f7f9fc;padding:20px 28px;border-top:1px solid #e8edf5">
          ${support}
          <p style="margin:${support ? '8px' : '0'} 0 0;color:#8aa5cb;font-size:11px">© ${year} ${BRAND}. This is a transactional message. Please do not share it.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

function otpBlock(code: string, expiresIn?: string): string {
  return `<p style="margin:0 0 8px;color:#4a628c;font-size:14px">Your one-time code is:</p>
  <div style="margin:8px 0 4px;padding:18px;border:1px dashed ${GOLD};border-radius:10px;background:#fffaf0;text-align:center">
    <span style="display:inline-block;color:${NAVY};font-size:32px;letter-spacing:10px;font-weight:700;font-family:'Courier New',Courier,monospace">${escapeHtml(code)}</span>
  </div>
  ${expiresIn ? `<p style="margin:6px 0 0;color:#7b8fa9;font-size:12px">This code expires in ${escapeHtml(expiresIn)}.</p>` : ''}`;
}

/** Render one of the branded templates. Never logs or returns secrets. */
export function renderEmail(key: EmailTemplateKey, data: EmailTemplateData = {}): RenderedEmail {
  const spec = SPECS[key];
  const siteUrl = siteUrlOrDefault(data.siteUrl);
  const supportEmail = String(data.supportEmail ?? '').trim();
  const greetingName = firstName(data.name);
  const greeting = greetingName ? `Hi ${greetingName},` : 'Dear traveller,';
  const heading = String(data.heading ?? spec.heading).trim() || spec.heading;

  if (spec.showOtp && !/^\d{6,8}$/.test(String(data.otp ?? ''))) {
    throw new Error(`missing_or_invalid_otp_for_${key}`);
  }

  const htmlParts: string[] = [];
  const textParts: string[] = [BRAND, '', greeting, heading, '', spec.intro];

  htmlParts.push(`<p style="margin:0 0 14px;color:#33496f;font-size:15px;line-height:1.65">${escapeHtml(greeting)}</p>`);
  htmlParts.push(`<p style="margin:0 0 12px;color:#33496f;font-size:15px;line-height:1.65">${escapeHtml(spec.intro)}</p>`);

  const message = String(data.message ?? spec.message ?? '').trim();
  if (message) {
    htmlParts.push(`<p style="margin:0 0 12px;color:#33496f;font-size:15px;line-height:1.7">${escapeHtml(message)}</p>`);
    textParts.push('', message);
  }

  if (spec.showOtp) {
    const code = String(data.otp ?? '');
    htmlParts.push(otpBlock(code, data.otpExpiresIn ?? spec.otpExpiresIn));
    textParts.push('', `Your verification code: ${code}`);
    if (data.otpExpiresIn ?? spec.otpExpiresIn) {
      textParts.push(`This code expires in ${data.otpExpiresIn ?? spec.otpExpiresIn}.`);
    }
  }

  const lines = data.lines ?? [];
  if (lines.length > 0) {
    if (spec.sectionTitle) {
      htmlParts.push(`<p style="margin:24px 0 0;color:${NAVY};font-size:14px;font-weight:700">${escapeHtml(spec.sectionTitle)}</p>`);
      textParts.push('', spec.sectionTitle + ':');
    }
    htmlParts.push(detailsTable(lines));
    for (const line of lines) textParts.push(`${line.label}: ${line.value}`);
  }

  const ctaLabel = data.cta?.label ?? spec.cta?.label ?? 'Continue';
  const ctaHref = safeUrl(
    data.cta?.href ?? (spec.cta ? `${siteUrl}${spec.cta.path}` : undefined),
    siteUrl || undefined,
  );
  htmlParts.push(ctaButton(ctaHref, ctaLabel));
  if (ctaHref) textParts.push('', `${ctaLabel}: ${ctaHref}`);

  const closing = String(data.message ? '' : spec.closing ?? '').trim();
  if (closing) {
    htmlParts.push(`<p style="margin:24px 0 0;color:#5b739c;font-size:13px;line-height:1.65">${escapeHtml(closing)}</p>`);
    textParts.push('', closing);
  }

  if (supportEmail) textParts.push('', `Need help? ${supportEmail}`);

  return {
    subject: spec.subject,
    text: textParts.join('\n'),
    html: shell(spec.eyebrow, heading, htmlParts.join('\n'), supportEmail),
  };
}

/** Backwards-compatible helper used by the existing booking notification functions. */
export function bookingEmailTemplate(input: {
  title: string;
  heading: string;
  lines: Array<{ label: string; value: string }>;
  ctaLabel?: string;
  ctaHref?: string;
}): RenderedEmail {
  const rendered = renderEmail('booking_updated', {
    heading: input.heading,
    message: input.title,
    lines: input.lines,
    cta: input.ctaHref ? { label: input.ctaLabel ?? 'View booking', href: input.ctaHref } : undefined,
  });
  return { ...rendered, subject: input.heading };
}
