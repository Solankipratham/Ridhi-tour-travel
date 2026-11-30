// ---------------------------------------------------------------------------
// _shared/webhook.ts — Standard Webhooks verification for Supabase Auth's
// Send Email hook. Supabase signs the raw body with webhook-id/timestamp/
// signature headers, not the older x-supabase-hook-signature HMAC header.
// ---------------------------------------------------------------------------

import { Webhook } from 'npm:standardwebhooks@1.0.0';
import { logger } from './log.ts';

function hookSecret(): string {
  const raw = String(
    Deno.env.get('SEND_EMAIL_HOOK_SECRET') ?? Deno.env.get('SUPABASE_AUTH_EMAIL_HOOK_SECRET') ?? '',
  ).trim();
  if (raw.startsWith('v1,whsec_')) return raw.slice('v1,'.length);
  if (raw.startsWith('whsec_')) return raw;
  return raw ? `whsec_${raw}` : '';
}

/** Verify an Auth email hook request against its raw, unmodified body. */
export function verifyEmailHook(req: Request, rawBody: string): boolean {
  const secret = hookSecret();
  if (!secret) {
    logger.error('webhook', 'email_hook_secret_missing');
    return false;
  }

  const headers: Record<string, string> = {};
  req.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  try {
    const wh = new Webhook(secret);
    wh.verify(rawBody, headers);
    return true;
  } catch {
    return false;
  }
}
