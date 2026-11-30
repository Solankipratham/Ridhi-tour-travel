/**
 * Live email-OTP smoke check.
 *
 * Uses the service-role key only on the server to create a temporary Auth
 * user and read the generated one-time token. It then verifies that token
 * through the public Auth API with the same `email` type used by the website.
 * The token, access token and refresh token are never printed or stored.
 */
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const envText = fs.readFileSync(new URL('../.env.server.local', import.meta.url), 'utf8');
const env = {};
for (const line of envText.split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
  if (match) env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
}

if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('.env.server.local must define SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
}

const anonKey = process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
if (!anonKey) {
  throw new Error('Set VITE_SUPABASE_ANON_KEY for this check (publishable key only).');
}

const email = `otp.smoke.${Date.now()}@example.com`;
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let userId = null;
try {
  const { data, error } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email,
    options: { redirectTo: 'http://localhost:5173/verify-otp' },
  });
  if (error) throw error;

  userId = data.user?.id ?? null;
  const token = data.properties?.email_otp ?? '';
  if (!token) throw new Error('Supabase did not generate an email OTP for the test user.');

  const response = await fetch(`${env.SUPABASE_URL}/auth/v1/verify`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      authorization: `Bearer ${anonKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ email, token, type: 'email' }),
  });
  const payload = await response.json();

  if (!response.ok || !payload.access_token) {
    throw new Error(`OTP verification failed: ${payload.msg ?? payload.message ?? response.status}`);
  }

  console.log(`PASS  email OTP generated (${token.length} digits) and verified with type "email"`);
  console.log('PASS  verification established a Supabase session');
} finally {
  if (userId) {
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) console.warn(`WARN  temporary OTP user cleanup failed: ${deleteError.message}`);
  }
}
