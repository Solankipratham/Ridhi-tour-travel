#!/usr/bin/env node
/**
 * Read-only Supabase connectivity check.
 * Loads gitignored .env.local / .env.server.local without printing secrets.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { loadServerEnv } from './lib/temp-admin-env.mjs';

const LOCAL_ENV_FILE = '.env.local';
const LOCAL_KEYS = new Set([
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  'VITE_SITE_URL',
]);

function loadLocalEnv() {
  const file = resolve(process.cwd(), LOCAL_ENV_FILE);
  if (!existsSync(file)) return;

  for (const rawLine of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator < 0) continue;

    const key = line.slice(0, separator).trim().replace(/^export\s+/, '');
    if (!LOCAL_KEYS.has(key) || process.env[key] !== undefined) continue;

    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function clean(message) {
  return message.replace(/https?:\/\/[^\s)]+/g, '<url>').slice(0, 240);
}

function errorMessage(error) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object') {
    return String(error.message ?? error.hint ?? error.details ?? JSON.stringify(error));
  }
  return String(error);
}

async function check(label, fn) {
  try {
    const detail = await fn();
    console.log(`PASS  ${label}${detail ? ` — ${detail}` : ''}`);
    return true;
  } catch (error) {
    console.log(`FAIL  ${label} — ${clean(errorMessage(error))}`);
    return false;
  }
}

async function main() {
  loadLocalEnv();
  loadServerEnv();

  const url = (process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL ?? '').trim();
  const publishableKey = (
    process.env.VITE_SUPABASE_ANON_KEY ??
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
    ''
  ).trim();
  const secretKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  const jwksUrl = (process.env.SUPABASE_JWKS_URL ?? '').trim();

  if (!url || !publishableKey || !secretKey) {
    throw new Error(
      'Missing URL/publishable/secret key. Check .env.local and .env.server.local.',
    );
  }

  console.log('Supabase connectivity check (read-only)');
  console.log(`  Project URL: ${clean(url)}`);
  console.log('');

  const results = [];

  results.push(await check('Auth endpoint accepts publishable key', async () => {
    const response = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: publishableKey },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await response.json();
    return 'auth/v1/settings reachable';
  }));

  if (jwksUrl) {
    results.push(await check('JWKS endpoint reachable', async () => {
      const response = await fetch(jwksUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = await response.json();
      if (!Array.isArray(body.keys)) throw new Error('unexpected JWKS payload');
      return `${body.keys.length} key(s)`;
    }));
  }

  const anon = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const service = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  results.push(await check('Public REST read (site_content)', async () => {
    const { data, error } = await anon.from('site_content').select('section_key').limit(1);
    if (error) throw error;
    return `site_content readable; ${data?.length ?? 0} sample row(s)`;
  }));

  results.push(await check('Service REST read (user_roles)', async () => {
    const { data, error } = await service.from('user_roles').select('user_id').limit(1);
    if (error) throw error;
    return `${data?.length ?? 0} sample role row(s)`;
  }));

  results.push(await check('Auth Admin API reachable with secret key', async () => {
    const { data, error } = await service.auth.admin.listUsers({ page: 1, perPage: 1 });
    if (error) throw error;
    return `${data.users.length} user sample read`;
  }));

  results.push(await check('Anon cannot read user_roles', async () => {
    const { error } = await anon.from('user_roles').select('user_id').limit(1);
    if (!error) throw new Error('anon unexpectedly received a successful response');
    return 'access denied as expected';
  }));

  console.log('');
  if (results.every(Boolean)) {
    console.log('All connectivity checks passed.');
  } else {
    console.log('Some connectivity checks failed. Review the FAIL rows above.');
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(`Connectivity check could not start: ${clean(error.message)}`);
  process.exit(1);
});
