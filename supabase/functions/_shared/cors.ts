
// ---------------------------------------------------------------------------
// _shared/cors.ts — strict CORS with an explicit origin allowlist.
// ---------------------------------------------------------------------------

export const DEFAULT_ALLOWED_ORIGINS = [
  'https://riddhitravels.in',
  'https://www.riddhitravels.in',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

export function getAllowedOrigins(): string[] {
  const fromEnv = Deno.env.get('ALLOWED_ORIGINS');

  if (fromEnv && fromEnv.trim().length > 0) {
    return fromEnv
      .split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter((o) => /^https?:\/\/[^/\s]+$/.test(o));
  }

  return DEFAULT_ALLOWED_ORIGINS;
}

export function corsHeaders(
  origin: string | null,
): Record<string, string> {
  const allowed = getAllowedOrigins();
  const normalizedOrigin = origin?.replace(/\/$/, '') ?? null;
  const isAllowed =
    normalizedOrigin !== null && allowed.includes(normalizedOrigin);

  return {
    // Reflect only approved origins; never use a wildcard.
    'Access-Control-Allow-Origin': isAllowed
      ? normalizedOrigin
      : allowed[0] ?? '',

    'Access-Control-Allow-Headers': [
      'authorization',
      'x-client-info',
      'apikey',
      'content-type',
      'x-application-name',
      'x-supabase-hook-signature',
      'x-supabase-hook-event',
      'x-razorpay-signature',
    ].join(', '),

    'Access-Control-Allow-Methods':
      'GET, POST, PUT, PATCH, DELETE, OPTIONS',

    'Access-Control-Max-Age': '86400',
    'Access-Control-Allow-Credentials': 'false',
    'Vary': 'Origin',
  };
}

export function handleCors(req: Request): Response | null {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(req.headers.get('Origin')),
    });
  }

  return null;
}

export function jsonResponse(
  body: unknown,
  status = 200,
  origin: string | null = null,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...corsHeaders(origin),
      ...extraHeaders,
    },
  });
}

/** Safe error envelope — never leaks internals to callers. */
export function errorResponse(
  message: string,
  status: number,
  origin: string | null = null,
  code = 'error',
): Response {
  return jsonResponse(
    { error: message, code },
    status,
    origin,
  );
}
