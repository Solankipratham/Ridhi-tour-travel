// ---------------------------------------------------------------------------
// apply-auth-email-templates.mjs — pushes the 13 branded Supabase Auth
// dashboard templates (6 authentication + 7 security notifications) to the
// hosted project through the Management API.
//
// Usage:
//   export SUPABASE_ACCESS_TOKEN="..."   # https://supabase.com/dashboard/account/tokens
//   node scripts/apply-auth-email-templates.mjs            # apply
//   node scripts/apply-auth-email-templates.mjs --dry-run  # preview only
//
// Security rules honoured here:
//   * the access token is read from the environment at RUNTIME and is never
//     printed, logged, written to disk or committed
//   * no Supabase secret (service-role key, SMTP password, Resend key) is
//     read or sent anywhere — this endpoint only updates public template HTML
//   * --dry-run performs no network requests at all
// ---------------------------------------------------------------------------

import { buildAuthTemplatePayload, TEMPLATE_INVENTORY } from './auth-email-templates.mjs';

const PROJECT_REF = process.env.PROJECT_REF || 'oqcuvyytcgwkhzwbdcbd';
const API_BASE = 'https://api.supabase.com/v1';
const dryRun = process.argv.includes('--dry-run');

function fail(message, detail) {
  console.error(`\n[auth-templates] FAILED: ${message}`);
  if (detail) console.error(detail);
  process.exit(1);
}

const token = (process.env.SUPABASE_ACCESS_TOKEN || '').trim();

const payload = buildAuthTemplatePayload();
const keyCount = Object.keys(payload).length;

console.log('[auth-templates] Riddhi Tour & Travels — Supabase Auth email templates');
console.log(`[auth-templates] project ref : ${PROJECT_REF}`);
console.log(`[auth-templates] payload keys: ${keyCount}`);
console.log('[auth-templates] templates:');
for (const line of TEMPLATE_INVENTORY) console.log(`  - ${line}`);

if (dryRun) {
  console.log('\n[auth-templates] DRY RUN — no request sent. Re-run without --dry-run to apply.');
  process.exit(0);
}

if (!token) {
  fail(
    'SUPABASE_ACCESS_TOKEN is not set.',
    'Create a personal access token at https://supabase.com/dashboard/account/tokens\n' +
      'then run:  export SUPABASE_ACCESS_TOKEN="your-token"   (PowerShell: $env:SUPABASE_ACCESS_TOKEN="your-token")',
  );
}

const endpoint = `${API_BASE}/projects/${PROJECT_REF}/config/auth`;

try {
  const res = await fetch(endpoint, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      apikey: token,
    },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  if (!res.ok) {
    // Never echo the token; only the API's own error message is shown.
    let detail = text.slice(0, 600);
    if (res.status === 401 || res.status === 403) {
      detail = 'The access token is missing, expired or lacks the required scope.';
    } else if (res.status === 404) {
      detail = `Project "${PROJECT_REF}" was not found for this token.`;
    }
    fail(`Management API responded ${res.status}.`, detail);
  }

  console.log(`\n[auth-templates] OK — ${keyCount} template keys updated on project ${PROJECT_REF}.`);
  console.log('[auth-templates] Verify at https://supabase.com/dashboard/project/' + PROJECT_REF + '/auth/templates');
  console.log('[auth-templates] These native templates do not control Resend-hook delivery; keep the Send Email hook enabled for Resend.');
} catch (error) {
  fail('Network error while calling the Management API.', String(error?.message ?? error));
}
