// ---------------------------------------------------------------------------
// _shared/email.ts — transactional email via Resend (server-side only).
// The API key and sender identities live exclusively in Edge Function secrets.
// No hardcoded sender address is used: an unverified domain must be configured
// explicitly before any message is sent.
// ---------------------------------------------------------------------------

import { logger } from './log.ts';

export {
  bookingEmailTemplate,
  escapeHtml,
  renderEmail,
} from './email-templates.ts';
export type {
  EmailLine,
  EmailTemplateData,
  EmailTemplateKey,
  RenderedEmail,
} from './email-templates.ts';

import type { RenderedEmail } from './email-templates.ts';

export interface SendEmailInput {
  to: string;
  subject: string;
  /** Plain-text body (always provided for deliverability). */
  text: string;
  /** Sanitised HTML produced by the shared template system. */
  html?: string;
  tag?: string;
  /** Selects an optional function-specific From secret. */
  fromKind?: EmailFromKind;
  /** Resend idempotency key; callers should derive this from stable, safe IDs. */
  idempotencyKey?: string;
  /** Optional reply-to address, normally SUPPORT_EMAIL. */
  replyTo?: string;
}

export interface EmailResult {
  ok: boolean;
  id?: string;
  error?: string;
}

export type EmailFromKind = 'default' | 'booking' | 'support';

function env(name: string): string {
  return String(Deno.env.get(name) ?? '').trim();
}

/** Resolve the configured From header. Never falls back to a hardcoded domain. */
export function resolveFrom(kind: EmailFromKind = 'default'): string | null {
  const specific =
    kind === 'booking'
      ? env('BOOKING_EMAIL_FROM')
      : kind === 'support'
        ? env('SUPPORT_EMAIL_FROM')
        : '';
  return specific || env('EMAIL_FROM') || null;
}

export function getSupportEmail(): string {
  return env('SUPPORT_EMAIL');
}

export function getAdminEmails(): string[] {
  const configured = env('ADMIN_EMAIL').trim();
  return [...new Set(
    `${configured ? `${configured},` : ''}riddhitourandtravels1807@gmail.com`
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter((value) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)),
  )];
}

export function getSiteUrl(): string {
  return env('SITE_URL').replace(/\/$/, '');
}

export async function sendEmail(input: SendEmailInput): Promise<EmailResult> {
  const apiKey = env('RESEND_API_KEY');
  if (!apiKey) {
    logger.warn('email', 'RESEND_API_KEY not configured; skipping send');
    return { ok: false, error: 'email_not_configured' };
  }

  const from = resolveFrom(input.fromKind ?? 'default');
  if (!from) {
    logger.warn('email', 'EMAIL_FROM not configured; skipping send');
    return { ok: false, error: 'email_from_not_configured' };
  }

  const replyTo = input.replyTo || getSupportEmail() || undefined;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(input.idempotencyKey ? { 'Idempotency-Key': input.idempotencyKey.slice(0, 200) } : {}),
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject.slice(0, 300),
        text: input.text,
        ...(input.html ? { html: input.html } : {}),
        ...(replyTo ? { reply_to: replyTo } : {}),
        ...(input.tag ? { tags: [{ name: 'category', value: input.tag.slice(0, 60) }] } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };

    if (res.ok && json.id) {
      logger.info('email', 'sent', { id: json.id, tag: input.tag });
      return { ok: true, id: json.id };
    }

    const reason = String(json.message ?? 'provider_error').slice(0, 200);
    logger.error('email', 'resend_rejected', { status: res.status, reason, tag: input.tag });
    return { ok: false, error: reason };
  } catch (err) {
    logger.error('email', 'resend_request_failed', { err: (err as Error).name });
    return { ok: false, error: 'provider_unreachable' };
  }
}

/** Send a rendered shared template with one consistent provider call. */
export async function sendRenderedEmail(options: {
  to: string;
  rendered: RenderedEmail;
  tag: string;
  fromKind?: EmailFromKind;
  idempotencyKey?: string;
}): Promise<EmailResult> {
  return sendEmail({
    to: options.to,
    subject: options.rendered.subject,
    text: options.rendered.text,
    html: options.rendered.html,
    tag: options.tag,
    fromKind: options.fromKind,
    replyTo: getSupportEmail() || undefined,
    idempotencyKey: options.idempotencyKey,
  });
}
