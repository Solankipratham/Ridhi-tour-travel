// ---------------------------------------------------------------------------
// _shared/email.ts — transactional email via Resend (server-side only).
// The API key lives exclusively in Supabase Edge Function secrets.
// ---------------------------------------------------------------------------

import { logger } from './log.ts';

export interface SendEmailInput {
  to: string;
  subject: string;
  /** Plain-text body (always provided for deliverability). */
  text: string;
  /** Sanitised HTML — caller must never interpolate untrusted HTML. */
  html?: string;
  tag?: string;
}

export interface EmailResult {
  ok: boolean;
  id?: string;
  error?: string;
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

export async function sendEmail(input: SendEmailInput): Promise<EmailResult> {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  if (!apiKey) {
    logger.warn('email', 'RESEND_API_KEY not configured; skipping send');
    return { ok: false, error: 'email_not_configured' };
  }

  const from = Deno.env.get('EMAIL_FROM') ?? `${BRAND} <bookings@riddhitravels.in>`;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        ...(input.html ? { html: input.html } : {}),
        ...(input.tag ? { tags: [{ name: 'category', value: input.tag }] } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };

    if (res.ok && json.id) {
      logger.info('email', 'sent', { id: json.id, tag: input.tag });
      return { ok: true, id: json.id };
    }

    logger.error('email', 'resend_rejected', { status: res.status, message: json.message });
    return { ok: false, error: String(json.message ?? 'provider_error').slice(0, 200) };
  } catch (err) {
    logger.error('email', 'resend_request_failed', { err: (err as Error).name });
    return { ok: false, error: 'provider_unreachable' };
  }
}

// ---------------------------------------------------------------------------
// Branded templates — all interpolations pass through escapeHtml().
// ---------------------------------------------------------------------------

function shell(title: string, bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f4f6fa;font-family:Arial,Helvetica,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6fa;padding:24px 0">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e3e9f3">
        <tr><td style="background:#0a1729;padding:20px 28px">
          <span style="color:#ffffff;font-size:18px;font-weight:bold">${BRAND}</span>
          <span style="color:#c9962f;font-size:18px;font-weight:bold"> • </span>
          <span style="color:#c9962f;font-size:13px;letter-spacing:1px">riddhitravels.in</span>
        </td></tr>
        <tr><td style="padding:28px">
          <h1 style="margin:0 0 16px;font-size:20px;color:#0a1729">${escapeHtml(title)}</h1>
          ${bodyHtml}
        </td></tr>
        <tr><td style="background:#f2f5fa;padding:18px 28px;font-size:12px;color:#6d8bbc">
          © ${new Date().getFullYear()} ${BRAND} · This is a transactional message regarding your booking.
        </td></tr>
      </table>
    </td></tr>
  </table></body></html>`;
}

export function bookingEmailTemplate(input: {
  title: string;
  heading: string;
  lines: Array<{ label: string; value: string }>;
  ctaLabel?: string;
  ctaHref?: string;
}): { subject: string; text: string; html: string } {
  const rows = input.lines
    .map(
      (l) =>
        `<tr><td style="padding:8px 0;color:#4a6ba3;font-size:13px">${escapeHtml(l.label)}</td>` +
        `<td style="padding:8px 0;color:#0a1729;font-size:14px;font-weight:bold;text-align:right">${escapeHtml(l.value)}</td></tr>`,
    )
    .join('');

  const cta = input.ctaHref
    ? `<p style="margin:24px 0 0"><a href="${escapeHtml(input.ctaHref)}" style="background:#c9962f;color:#0a1729;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:14px">${escapeHtml(input.ctaLabel ?? 'View booking')}</a></p>`
    : '';

  const html = shell(
    input.heading,
    `<p style="color:#2c4170;font-size:14px;line-height:1.6">Dear traveller,</p>
     <p style="color:#2c4170;font-size:14px;line-height:1.6">${escapeHtml(input.title)}</p>
     <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e3e9f3;border-bottom:1px solid #e3e9f3;margin-top:8px">${rows}</table>
     ${cta}`,
  );

  const text = [
    `${BRAND}`,
    '',
    `Dear traveller,`,
    input.title,
    '',
    ...input.lines.map((l) => `${l.label}: ${l.value}`),
    '',
    'Need help? Reply to this email or WhatsApp us.',
  ].join('\n');

  return { subject: input.heading, text, html };
}
