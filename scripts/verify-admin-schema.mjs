#!/usr/bin/env node
/**
 * Read-only preflight for the admin schema, secure bootstrap RPC and Storage.
 * Uses the service key server-side and never prints row data or secrets.
 */
import { createClient } from '@supabase/supabase-js';
import { loadServerEnv } from './lib/temp-admin-env.mjs';

const REQUIRED_TABLES = [
  'profiles',
  'user_roles',
  'destinations',
  'packages',
  'bookings',
  'payments',
  'booking_status_history',
  'notification_logs',
  'webhook_events',
  'audit_logs',
  'enquiries',
  'vehicle_categories',
  'vehicles',
  'vehicle_images',
  'drivers',
  'trip_bookings',
  'trip_booking_status_history',
  'trip_booking_notes',
  'corporate_clients',
  'corporate_enquiries',
  'package_enquiries',
  'pricing_rules',
  'rental_packages',
  'coupons',
  'gallery',
  'reviews',
  'invoices',
  'trip_notifications',
  'business_settings',
  'site_content',
  'booking_services',
  'home_fare_vehicles',
  'email_delivery_logs',
  'user_activity',
];

function clean(message) {
  return message.replace(/https?:\/\/[^\s)]+/g, '<url>').slice(0, 200);
}

async function main() {
  loadServerEnv();
  const url = (process.env.SUPABASE_URL ?? '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!url || !key) throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log('Admin schema preflight (read-only)');
  console.log('');

  const missing = [];
  await Promise.all(REQUIRED_TABLES.map(async (table) => {
    const { error } = await supabase.from(table).select('*').limit(1);
    if (error) missing.push(`${table}: ${clean(error.message)}`);
  }));

  if (missing.length === 0) {
    console.log(`PASS  All ${REQUIRED_TABLES.length} required tables are reachable`);
  } else {
    console.log(`FAIL  ${missing.length} required table(s) missing or unreadable:`);
    for (const item of missing.sort()) console.log(`      ${item}`);
  }

  const { error: rpcError } = await supabase.rpc('grant_admin_role', {
    p_email: '__schema_probe__@invalid.local',
  });
  if (rpcError && /no auth user found/i.test(rpcError.message)) {
    console.log('PASS  public.grant_admin_role exists and is callable by service_role');
  } else {
    console.log(`FAIL  public.grant_admin_role probe — ${clean(rpcError?.message ?? 'unexpected success')}`);
  }

  const bucketResponse = await fetch(`${url}/storage/v1/bucket/fleet-media`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (bucketResponse.ok) {
    console.log('PASS  fleet-media Storage bucket exists');
  } else {
    console.log(`FAIL  fleet-media Storage bucket — HTTP ${bucketResponse.status}`);
  }

  console.log('');
  if (missing.length === 0 && rpcError && /no auth user found/i.test(rpcError.message) && bucketResponse.ok) {
    console.log('Admin schema preflight passed.');
  } else {
    process.exitCode = 1;
    console.log('Admin schema preflight found issues. Apply missing migrations before testing.');
  }
}

main().catch((error) => {
  console.error(`Preflight could not start: ${clean(error.message)}`);
  process.exit(1);
});
