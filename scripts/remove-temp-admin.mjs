#!/usr/bin/env node
/**
 * Remove the temporary admin created by create-temp-admin.mjs.
 *
 * Explicit confirmation is required. This script refuses to remove a user
 * that is not marked temporary_admin or that owns bookings.
 *
 * Usage:
 *   npm run admin:temp:remove -- --email temp-admin@example.com --confirm-remove
 */
import { createClient } from '@supabase/supabase-js';
import { getServerConfig } from './lib/temp-admin-env.mjs';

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

async function main() {
  const { supabaseUrl, serviceRoleKey, email } = getServerConfig(process.argv.slice(2), {
    requireRemovalConfirmation: true,
  });

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const user = await findUserByEmail(supabase.auth.admin, email);
  if (!user) {
    console.log('No matching auth user was found. Nothing was removed.');
    return;
  }

  if (user.user_metadata?.temporary_admin !== true) {
    throw new Error(
      'Refusing to remove this user because it is not marked temporary_admin by the setup script.',
    );
  }

  const { count: bookingCount, error: bookingError } = await supabase
    .from('bookings')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id);
  if (bookingError) throw bookingError;
  if (bookingCount && bookingCount > 0) {
    throw new Error(
      'Refusing to remove this user because it owns bookings. Reassign or clean up those records first.',
    );
  }

  // user_roles and profiles cascade from auth.users (0002_tables.sql).
  const { error } = await supabase.auth.admin.deleteUser(user.id);
  if (error) throw error;

  console.log('Temporary admin removed.');
  console.log(`  Email: ${email}`);
  console.log(`  Auth user ID: ${user.id}`);
}

main().catch((error) => {
  const message =
    error instanceof Error
      ? error.message
      : error && typeof error === 'object'
        ? String(error.message ?? error.hint ?? error.details ?? JSON.stringify(error))
        : String(error);
  console.error(`\nTemporary admin removal failed: ${message}\n`);
  process.exit(1);
});
