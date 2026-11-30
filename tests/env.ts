/**
 * Deno runtime shim for executing Supabase Edge Functions under Vitest/Node.
 *
 * Edge Functions use two Deno globals:
 *   - Deno.env.get(...)  -> backed by a mutable test env store
 *   - Deno.serve(handler) -> captures the handler so tests can invoke it with
 *                            a standard WHATWG Request
 *
 * This module MUST be imported by tests/setup.ts (which Vitest runs before
 * every test file) so the globals exist before any Edge Function is imported.
 */

interface CapturedHandler {
  (req: Request): Response | Promise<Response>;
}

const DEFAULT_ENV: Record<string, string> = {
  SUPABASE_URL: 'https://test-project.supabase.co',
  SUPABASE_ANON_KEY: 'test-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
  SUPABASE_AUTH_HOOK_SECRET: 'test-auth-hook-secret',
  RAZORPAY_KEY_ID: 'rzp_test_key12345',
  RAZORPAY_KEY_SECRET: 'test-razorpay-key-secret',
  RAZORPAY_WEBHOOK_SECRET: 'test-razorpay-webhook-secret',
  FAST2SMS_API_KEY: 'test-fast2sms-api-key',
  FAST2SMS_TEMPLATE_ID: 'test-sms-template-id',
  FAST2SMS_BOOKING_TEMPLATE_ID: 'test-booking-template-id',
  FAST2SMS_SENDER_ID: 'RIDDHI',
  RESEND_API_KEY: 'test-resend-api-key',
  EMAIL_FROM: 'Riddhi Tour & Travels <bookings@riddhitravels.in>',
  SITE_URL: 'https://riddhitravels.in',
  ALLOWED_ORIGINS: 'https://riddhitravels.in,https://www.riddhitravels.in',
};

const envStore = new Map<string, string>(Object.entries(DEFAULT_ENV));
const handlers: CapturedHandler[] = [];

/** Reset the env store to the documented defaults. */
export function resetEnv(): void {
  envStore.clear();
  for (const [k, v] of Object.entries(DEFAULT_ENV)) envStore.set(k, v);
}

/** Override one or more env vars for a single test. */
export function setEnv(overrides: Record<string, string | undefined>): void {
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined) envStore.delete(k);
    else envStore.set(k, v);
  }
}

/** Remove env vars entirely (to simulate missing configuration). */
export function clearEnv(keys: string[]): void {
  for (const k of keys) envStore.delete(k);
}

/** All handlers registered via Deno.serve, in import order. */
export function edgeHandlers(): CapturedHandler[] {
  return [...handlers];
}

/** Drop captured handlers (called between tests to avoid stale state). */
export function resetEdgeHandlers(): void {
  handlers.length = 0;
}

declare global {
  // eslint-disable-next-line no-var
  var Deno: {
    env: { get(key: string): string | undefined };
    serve(handler: CapturedHandler): { shutdown(): Promise<void> };
  };
}

if (!globalThis.Deno) {
  globalThis.Deno = {
    env: {
      get: (key: string): string | undefined => envStore.get(key),
    },
    serve: (handler: CapturedHandler) => {
      handlers.push(handler);
      return { shutdown: async () => undefined };
    },
  };
}
