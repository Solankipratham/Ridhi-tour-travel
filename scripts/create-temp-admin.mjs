#!/usr/bin/env node
/**
 * Create a separate temporary administrator using the existing Supabase Auth
 * and role system. Node-only: the service-role key never reaches the browser.
 *
 * Usage:
 *   npm run admin:temp:create -- --email temp-admin@example.com
 *
 * Optional shell/.env.server.local values:
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TEMP_ADMIN_EMAIL,
 *   TEMP_ADMIN_FULL_NAME, TEMP_ADMIN_PASSWORD
 *
 * TEMP_ADMIN_PASSWORD is optional. When supplied, the account can use the
 * Admin Panel's real email/password login. It is never generated, printed or
 * added to the frontend. Without it, the Admin Panel's email OTP fallback works.
 */
import { createClient } from '@supabase/supabase-js';
import { getServerConfig } from './lib/temp-admin-env.mjs';

const PRIVILEGED_ROLES = ['admin', 'super_admin'];

function explain(error) {
  const message =
    error instanceof Error
      ? error.message
      : error && typeof error === 'object'
        ? String(error.message ?? error.hint ?? error.details ?? JSON.stringify(error))
        : String(error);
  if (message.includes('grant_admin_role')) {
    return `${message}\nRun scripts/sql/ensure-admin-functions.sql in the Supabase SQL editor first.`;
  }
  return message;
}

async function findUserByEmail(admin, email) {
  const perPage = 200;
  let page = 1;

  while (page <= 20) {
    const { data, error } = await admin.listUsers({ page, perPage, filter: email });
    if (error) throw error;

    const match = data.users.find((candidate) => (candidate.email ?? '').toLowerCase() === email);
    if (match) return match;
    if (data.users.length < perPage) return null;
    page += 1;
  }

  throw new Error('User search exceeded the safe page limit. Narrow the email address.');
}

async function readRoles(supabase, userId) {
  const { data, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .order('role', { ascending: false });

  if (error) throw error;
  return (data ?? []).map((row) => row.role);
}

async function main() {
  const { supabaseUrl, serviceRoleKey, email, fullName, password } = getServerConfig(process.argv.slice(2));

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let user = await findUserByEmail(supabase.auth.admin, email);

  if (user) {
    const existingRoles = await readRoles(supabase, user.id);
    if (existingRoles.some((role) => PRIVILEGED_ROLES.includes(role))) {
      throw new Error(
        'This email already has a privileged role. Create a separate temporary address instead of modifying an existing admin.',
      );
    }

    const { data, error } = await supabase.auth.admin.updateUserById(user.id, {
      email_confirm: true,
      ...(password ? { password } : {}),
      user_metadata: {
        ...(user.user_metadata ?? {}),
        full_name: fullName,
        temporary_admin: true,
      },
    });
    if (error) throw error;
    user = data.user;
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      email_confirm: true,
      ...(password ? { password } : {}),
      user_metadata: { full_name: fullName, temporary_admin: true },
    });
    if (error) throw error;
    user = data.user;
  }

  if (!user) throw new Error('Supabase did not return an auth user.');

  // Uses the existing service-role-only RPC; no RLS policy is changed.
  const { error: grantError } = await supabase.rpc('grant_admin_role', { p_email: email });
  if (grantError) {
    throw new Error(
      `Could not grant the admin role through public.grant_admin_role: ${grantError.message}`,
    );
  }

  // The signup trigger adds `customer`. Remove lower roles so this account has
  // one unambiguous privileged role. RLS is untouched; this uses service role.
  const { error: cleanupError } = await supabase
    .from('user_roles')
    .delete()
    .eq('user_id', user.id)
    .in('role', ['customer', 'support']);
  if (cleanupError) throw cleanupError;

  const roles = await readRoles(supabase, user.id);
  if (!roles.some((role) => PRIVILEGED_ROLES.includes(role))) {
    throw new Error('Role verification failed: no admin role was found after the grant.');
  }

  console.log('Temporary admin is ready.');
  console.log(`  Email: ${email}`);
  console.log(`  Auth user ID: ${user.id}`);
  console.log(`  Database roles: ${roles.join(', ')}`);
  if (password) {
    console.log('  Sign in at /admin/login using the password from TEMP_ADMIN_PASSWORD.');
    console.log('  The password is not printed or stored in any tracked file.');
  } else {
    console.log('  Sign in at /admin/login using the Email code fallback.');
    console.log('  No password was created. Set TEMP_ADMIN_PASSWORD to enable password login.');
  }
  console.log('  Remove later with: npm run admin:temp:remove -- --email ' + email + ' --confirm-remove');
}

main().catch((error) => {
  console.error(`\nTemporary admin setup failed: ${explain(error)}\n`);
  process.exit(1);
});
