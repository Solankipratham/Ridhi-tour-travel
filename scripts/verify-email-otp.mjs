/**
 * Live email-OTP smoke check.
 *
 * Uses the service-role key only on the server to generate a temporary signup
 * and read its OTP without delivering an email. It verifies through the public
 * Auth API with the same `signup` type used by the website, then checks profile
 * creation, verification sync and an authenticated profile update. Tokens are
 * never printed or stored.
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

const email = `otp.signup.${Date.now()}@example.com`;
const password = `Smoke-${crypto.randomUUID()}-aA1!`;
const phone = `+919${String(Math.floor(Math.random() * 1_000_000_000)).padStart(9, '0')}`;
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let userId = null;
try {
  const { data, error } = await admin.auth.admin.generateLink({
    type: 'signup',
    email,
    password,
    options: {
      redirectTo: 'http://localhost:5173/verify-otp',
      data: {
        full_name: 'OTP Smoke Test',
        phone,
        notification_pref: 'email',
      },
    },
  });
  if (error) throw error;

  userId = data.user?.id ?? null;
  const token = data.properties?.email_otp ?? '';
  if (!token) throw new Error('Supabase did not generate an email OTP for the test user.');

  const { data: seededProfile, error: profileError } = await admin
    .from('profiles')
    .select('id, full_name, email_verified')
    .eq('id', userId)
    .maybeSingle();
  if (profileError) throw new Error(`Signup profile lookup failed: ${profileError.code ?? 'database_error'}`);
  if (!seededProfile || seededProfile.full_name !== 'OTP Smoke Test') {
    throw new Error('Signup did not seed the profile through the auth trigger.');
  }
  if (seededProfile.email_verified) throw new Error('Signup profile was verified before OTP confirmation.');

  const response = await fetch(`${env.SUPABASE_URL}/auth/v1/verify`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      authorization: `Bearer ${anonKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ email, token, type: 'signup' }),
  });
  const payload = await response.json();

  if (!response.ok || !payload.access_token) {
    throw new Error(`OTP verification failed: ${payload.msg ?? payload.message ?? response.status}`);
  }

  const { data: verifiedProfile, error: verifiedProfileError } = await admin
    .from('profiles')
    .select('email_verified')
    .eq('id', userId)
    .maybeSingle();
  if (verifiedProfileError) throw new Error(`Verified profile lookup failed: ${verifiedProfileError.code ?? 'database_error'}`);
  if (!verifiedProfile?.email_verified) {
    throw new Error('Auth accepted the OTP but the profile verification trigger did not update email_verified.');
  }

  const customer = createClient(env.SUPABASE_URL, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: sessionError } = await customer.auth.setSession({
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
  });
  if (sessionError) throw new Error('Could not establish the temporary signup session.');

  const { error: profileUpdateError } = await customer
    .from('profiles')
    .update({ notification_pref: 'email' })
    .eq('id', userId);
  if (profileUpdateError) {
    throw new Error(`Authenticated profile update failed: ${profileUpdateError.code ?? 'database_error'}`);
  }

  const { error: activityError } = await customer.rpc('log_user_activity', {
    p_user_id: userId,
    p_event_type: 'email_verified',
    p_title: 'OTP smoke test verified',
    p_description: 'Temporary signup verification smoke test.',
    p_metadata: { source: 'otp_smoke_test' },
  });
  if (activityError) {
    throw new Error(`Authenticated activity logging failed: ${activityError.code ?? 'database_error'}`);
  }

  console.log(`PASS  signup OTP generated (${token.length} digits) and verified with type "signup"`);
  console.log('PASS  profile seeded before confirmation and marked verified after OTP');
  console.log('PASS  authenticated profile update and activity logging');
} finally {
  if (userId) {
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) console.warn(`WARN  temporary OTP user cleanup failed: ${deleteError.message}`);
  }
}
