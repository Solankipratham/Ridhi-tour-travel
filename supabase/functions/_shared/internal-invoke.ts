// ---------------------------------------------------------------------------
// _shared/internal-invoke.ts — best-effort service-to-service Edge Function
// calls. Never blocks the primary request and never exposes keys to clients.
// ---------------------------------------------------------------------------

import { logger } from './log.ts';

export async function invokeInternal(
  functionName: string,
  payload: Record<string, unknown>,
  opts: { timeoutMs?: number } = {},
): Promise<boolean> {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) {
    logger.warn('internal-invoke', 'missing_service_config', { functionName });
    return false;
  }

  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/functions/v1/${functionName}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        apikey: key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 5_000),
    });
    if (!res.ok) {
      logger.warn('internal-invoke', 'call_failed', { functionName, status: res.status });
      return false;
    }
    return true;
  } catch {
    logger.warn('internal-invoke', 'call_unreachable', { functionName });
    return false;
  }
}
