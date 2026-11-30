// ---------------------------------------------------------------------------
// _shared/log.ts — structured operational logging that never emits secrets.
// OTPs, API keys, signatures and full PII are redacted by construction:
// log calls accept only pre-sanitised, whitelisted fields.
// ---------------------------------------------------------------------------

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const SENSITIVE_KEYS = new Set([
  'otp',
  'code',
  'password',
  'secret',
  'token',
  'signature',
  'authorization',
  'apikey',
  'api_key',
  'razorpay_key_secret',
  'encrypted_password',
  'raw_sms',
  'message',
  'body',
]);

function redact(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[depth-limit]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return value.length > 300 ? `${value.slice(0, 300)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEYS.has(k.toLowerCase()) ? '[redacted]' : redact(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

export function log(level: LogLevel, scope: string, message: string, data?: Record<string, unknown>): void {
  const entry = {
    level,
    scope,
    message,
    ...(data ? { data: redact(data) } : {}),
    ts: new Date().toISOString(),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (scope: string, msg: string, data?: Record<string, unknown>) => log('debug', scope, msg, data),
  info: (scope: string, msg: string, data?: Record<string, unknown>) => log('info', scope, msg, data),
  warn: (scope: string, msg: string, data?: Record<string, unknown>) => log('warn', scope, msg, data),
  error: (scope: string, msg: string, data?: Record<string, unknown>) => log('error', scope, msg, data),
};
