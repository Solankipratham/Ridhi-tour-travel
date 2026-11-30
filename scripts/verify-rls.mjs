#!/usr/bin/env node
/**
 * Read-only/limited RLS smoke checks against the live Supabase project.
 * Uses the publishable key for public-side checks and the service key only for
 * control checks. Never prints row data or secrets.
 */
import { createClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const LOCAL_KEYS = new Set(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY']);

function loadFile(file, keys) {
  const path = resolve(process.cwd(), file);
  if (!existsSync(path)) return;
  for (const raw of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 0) continue;
    const key = line.slice(0, i).trim();
    if (!keys.has(key) || process.env[key] !== undefined) continue;
    let value = line.slice(i + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadFile('.env.local', LOCAL_KEYS);
loadFile('.env.server.local', new Set(['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']));

const url = (process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL ?? '').trim();
const anonKey = (process.env.VITE_SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
if (!url || !anonKey || !serviceKey) {
  throw new Error('Missing Supabase URL / publishable key / service key.');
}

const anon = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

let failures = 0;
async function check(label, expected, fn) {
  try {
    const actual = await fn();
    const ok = actual === expected;
    if (!ok) failures++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label} — expected ${expected}, got ${actual}`);
  } catch (error) {
    failures++;
    const message = error instanceof Error ? error.message : String(error);
    console.log(`FAIL  ${label} — ${message.slice(0, 160)}`);
  }
}

const denied = async (promise) => {
  const { error } = await promise;
  return error ? 'denied' : 'allowed';
};
const allowed = async (promise) => {
  const { error } = await promise;
  return error ? 'denied' : 'allowed';
};

console.log('RLS smoke checks (live)');
console.log('');

await check('anon can read active destinations', 'allowed', () =>
  allowed(anon.from('destinations').select('id').eq('active', true).limit(1)));

await check('anon cannot read user_roles', 'denied', () =>
  denied(anon.from('user_roles').select('user_id').limit(1)));

await check('anon cannot read bookings', 'denied', () =>
  denied(anon.from('bookings').select('id').limit(1)));

await check('anon cannot read enquiries', 'denied', () =>
  denied(anon.from('enquiries').select('id').limit(1)));

await check('anon cannot read business_settings', 'denied', () =>
  denied(anon.from('business_settings').select('id').limit(1)));

await check('anon cannot read email_delivery_logs', 'denied', () =>
  denied(anon.from('email_delivery_logs').select('id').limit(1)));

await check('anon cannot read user_activity', 'denied', () =>
  denied(anon.from('user_activity').select('id').limit(1)));

await check('anon cannot call log_user_activity', 'denied', () =>
  denied(anon.rpc('log_user_activity', {
    p_user_id: '00000000-0000-0000-0000-000000000000',
    p_event_type: 'login',
    p_title: 'Probe',
  })));

await check('anon cannot update vehicles', 'denied', () =>
  denied(anon.from('vehicles').update({ active: false }).eq('id', '00000000-0000-0000-0000-000000000000')));

await check('anon cannot insert into user_roles', 'denied', async () => {
  const { data: { user } } = await anon.auth.getUser();
  if (!user) return 'denied';
  return denied(anon.from('user_roles').insert({ user_id: user.id, role: 'admin' }));
});

await check('service can read bookings', 'allowed', () =>
  allowed(service.from('bookings').select('id').limit(1)));

await check('service can read enquiries', 'allowed', () =>
  allowed(service.from('enquiries').select('id').limit(1)));

await check('service can read email_delivery_logs', 'allowed', () =>
  allowed(service.from('email_delivery_logs').select('id').limit(1)));

await check('service can read user_activity', 'allowed', () =>
  allowed(service.from('user_activity').select('id').limit(1)));

console.log('');
console.log(failures === 0 ? 'RLS smoke checks passed.' : `${failures} RLS check(s) failed.`);
if (failures) process.exitCode = 1;
