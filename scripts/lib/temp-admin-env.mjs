#!/usr/bin/env node
/**
 * Shared server-only configuration helper for the temporary admin scripts.
 *
 * These scripts are Node-only. They never import frontend modules and never
 * read VITE_* variables. Server secrets may be supplied directly through the
 * shell or through a gitignored .env.server.local file.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ENV_FILE = '.env.server.local';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const SERVER_KEYS = new Set([
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_JWKS_URL',
  'TEMP_ADMIN_EMAIL',
  'TEMP_ADMIN_FULL_NAME',
  'TEMP_ADMIN_PASSWORD',
  'CONFIRM_REMOVE',
]);

/** Load only known server keys from .env.server.local without overriding the shell. */
export function loadServerEnv(root = process.cwd()) {
  const file = resolve(root, ENV_FILE);
  if (!existsSync(file)) return false;

  for (const rawLine of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const separator = line.indexOf('=');
    if (separator < 0) continue;

    const key = line.slice(0, separator).trim().replace(/^export\s+/, '');
    if (!SERVER_KEYS.has(key) || process.env[key] !== undefined) continue;

    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }

  return true;
}

/** Read --name=value or --name value from a process.argv slice. */
export function parseArg(argv, name) {
  const prefixed = `--${name}=`;
  const inline = argv.find((arg) => arg.startsWith(prefixed));
  if (inline !== undefined) return inline.slice(prefixed.length);

  const index = argv.indexOf(`--${name}`);
  if (index >= 0) return argv[index + 1] ?? '';
  return undefined;
}

function assertNoPublicServiceRoleKey() {
  if (process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_KEY) {
    throw new Error(
      'A service-role key must never be a VITE_* variable. Remove it and set SUPABASE_SERVICE_ROLE_KEY only.',
    );
  }
}

function assertSupabaseUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('SUPABASE_URL is not a valid URL.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('SUPABASE_URL must use http:// or https://.');
  }
}

export function getServerConfig(argv = [], options = {}) {
  const { requireEmail = true, requireRemovalConfirmation = false } = options;
  loadServerEnv();
  assertNoPublicServiceRoleKey();

  const supabaseUrl = (process.env.SUPABASE_URL ?? '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Missing server configuration. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the shell or in .env.server.local.',
    );
  }
  assertSupabaseUrl(supabaseUrl);

  const email = (parseArg(argv, 'email') ?? process.env.TEMP_ADMIN_EMAIL ?? '').trim().toLowerCase();
  if (requireEmail && !EMAIL_RE.test(email)) {
    throw new Error('Provide a valid temporary admin email with --email or TEMP_ADMIN_EMAIL.');
  }

  if (requireRemovalConfirmation) {
    const confirmedByFlag = argv.includes('--confirm-remove');
    const confirmedByEnv = ['1', 'true', 'yes'].includes(
      (process.env.CONFIRM_REMOVE ?? '').trim().toLowerCase(),
    );
    if (!confirmedByFlag && !confirmedByEnv) {
      throw new Error(
        'Removal requires explicit confirmation. Add --confirm-remove only when you want the temporary account deleted.',
      );
    }
  }

  const fullName =
    (parseArg(argv, 'full-name') ?? process.env.TEMP_ADMIN_FULL_NAME ?? 'Temporary Admin').trim() ||
    'Temporary Admin';

  // Password comes only from the server environment, never from a VITE_* key,
  // source file, CLI history or committed config. It is optional so existing
  // OTP-only accounts keep working.
  const password = (process.env.TEMP_ADMIN_PASSWORD ?? '').trim();
  if (password && password.length < 8) {
    throw new Error('TEMP_ADMIN_PASSWORD must be at least 8 characters.');
  }

  return { supabaseUrl, serviceRoleKey, email, fullName, password };
}
