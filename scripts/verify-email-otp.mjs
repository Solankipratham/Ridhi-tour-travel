/**
 * Live email-OTP smoke check.
 *
 * Reads:
 * - .env.local for public Supabase configuration
 * - .env.server.local for server-only credentials
 *
 * Tests:
 * 1. Signup OTP generation
 * 2. Signup OTP verification
 * 3. Profile creation and verification sync
 * 4. Authenticated profile update
 * 5. Activity logging
 *
 * Temporary user is deleted afterward.
 * Tokens and secrets are never printed.
 */

import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

function loadEnvFile(filePath) {
  const env = {};

  if (!fs.existsSync(filePath)) {
    return env;
  }

  const text = fs.readFileSync(filePath, 'utf8');

  for (const line of text.split(/\r?\n/)) {
    const match = line.match(
      /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/
    );

    if (match) {
      let value = match[2];

      // Remove matching quotes
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }

      env[match[1]] = value;
    }
  }

  return env;
}

const projectRoot = new URL('../', import.meta.url);

const localEnv = loadEnvFile(
  new URL('../.env.local', import.meta.url)
);

const serverEnv = loadEnvFile(
  new URL('../.env.server.local', import.meta.url)
);

// Process environment has highest priority
const env = {
  ...localEnv,
  ...serverEnv,
  ...process.env,
};

// Public key compatibility
const anonKey =
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  localEnv.VITE_SUPABASE_ANON_KEY ||
  localEnv.SUPABASE_ANON_KEY ||
  localEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
  localEnv.SUPABASE_PUBLISHABLE_KEY;

// Supabase URL compatibility
const supabaseUrl =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  serverEnv.SUPABASE_URL ||
  localEnv.SUPABASE_URL ||
  localEnv.VITE_SUPABASE_URL;

const serviceRoleKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  serverEnv.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error(
    '.env.server.local must contain SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY'
  );
}

if (!anonKey) {
  throw new Error(
    'Public Supabase key not found. Check .env.local for VITE_SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY.'
  );
}

const email = `otp.signup.${Date.now()}@example.com`;
const password = `Smoke-${crypto.randomUUID()}-aA1!`;

const phone = `+919${String(
  Math.floor(Math.random() * 1_000_000_000)
).padStart(9, '0')}`;

const admin = createClient(
  supabaseUrl,
  serviceRoleKey,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

let userId = null;

try {
  // 1. Generate temporary signup OTP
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

  if (!userId) {
    throw new Error('Supabase did not return a temporary user ID.');
  }

  if (!token) {
    throw new Error('Supabase did not generate an email OTP.');
  }

  // 2. Verify profile was seeded
  const { data: seededProfile, error: profileError } = await admin
    .from('profiles')
    .select('id, full_name, email_verified')
    .eq('id', userId)
    .maybeSingle();

  if (profileError) {
    throw new Error(
      `Signup profile lookup failed: ${profileError.code ?? 'database_error'}`
    );
  }

  if (
    !seededProfile ||
    seededProfile.full_name !== 'OTP Smoke Test'
  ) {
    throw new Error(
      'Signup did not seed the profile through the auth trigger.'
    );
  }

  if (seededProfile.email_verified) {
    throw new Error(
      'Signup profile was verified before OTP confirmation.'
    );
  }

  // 3. Verify OTP using public Auth API
  const response = await fetch(`${supabaseUrl}/auth/v1/verify`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      authorization: `Bearer ${anonKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      email,
      token,
      type: 'signup',
    }),
  });

  const payload = await response.json();

  if (!response.ok || !payload.access_token) {
    throw new Error(
      `OTP verification failed: ${
        payload.msg ?? payload.message ?? response.status
      }`
    );
  }

  // 4. Verify email_verified sync
  const { data: verifiedProfile, error: verifiedProfileError } = await admin
    .from('profiles')
    .select('email_verified')
    .eq('id', userId)
    .maybeSingle();

  if (verifiedProfileError) {
    throw new Error(
      `Verified profile lookup failed: ${
        verifiedProfileError.code ?? 'database_error'
      }`
    );
  }

  if (!verifiedProfile?.email_verified) {
    throw new Error(
      'OTP was accepted but email_verified was not updated.'
    );
  }

  // 5. Create authenticated customer client
  const customer = createClient(
    supabaseUrl,
    anonKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );

  const { error: sessionError } = await customer.auth.setSession({
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
  });

  if (sessionError) {
    throw new Error(
      'Could not establish the temporary signup session.'
    );
  }

  // 6. Test authenticated profile update
  const { error: profileUpdateError } = await customer
    .from('profiles')
    .update({ notification_pref: 'email' })
    .eq('id', userId);

  if (profileUpdateError) {
    throw new Error(
      `Authenticated profile update failed: ${
        profileUpdateError.code ?? 'database_error'
      }`
    );
  }

  // 7. Test activity logging
  const { error: activityError } = await customer.rpc(
    'log_user_activity',
    {
      p_user_id: userId,
      p_event_type: 'email_verified',
      p_title: 'OTP smoke test verified',
      p_description: 'Temporary signup verification smoke test.',
      p_metadata: {
        source: 'otp_smoke_test',
      },
    }
  );

  if (activityError) {
    throw new Error(
      `Authenticated activity logging failed: ${
        activityError.code ?? 'database_error'
      }`
    );
  }

  console.log(
    `PASS  signup OTP generated (${token.length} digits) and verified with type "signup"`
  );

  console.log(
    'PASS  profile seeded before confirmation and marked verified after OTP'
  );

  console.log(
    'PASS  authenticated profile update and activity logging'
  );

} finally {
  // Cleanup temporary test user
  if (userId) {
    const { error: deleteError } =
      await admin.auth.admin.deleteUser(userId);

    if (deleteError) {
      console.warn(
        `WARN  temporary OTP user cleanup failed: ${deleteError.message}`
      );
    } else {
      console.log('PASS  temporary test user cleaned up');
    }
  }
}