#!/usr/bin/env node
/**
 * Lightweight secret scan for source-controlled files.
 *
 * This is not a replacement for a real secret scanner, but it catches the
 * common mistake of pasting a live key into client code or committing an
 * .env file. Environment templates, tests and build output are excluded.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const root = resolve(process.cwd());
const skipDirs = new Set(['.git', 'node_modules', 'dist', 'coverage', 'tests', 'scripts']);
const skipFiles = new Set(['.env.example', 'package-lock.json', 'tsconfig.tsbuildinfo']);
const sourceExtensions = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.css', '.html', '.sql', '.env', '.local',
]);

const rules = [
  {
    name: 'supabase service-role JWT',
    re: /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{20,}/,
  },
  {
    name: 'PEM private key',
    re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  },
  {
    name: 'hard-coded credential assignment',
    re: /\b(?:API_KEY|SECRET_KEY|KEY_SECRET|WEBHOOK_SECRET|SERVICE_ROLE_KEY|ACCESS_TOKEN|PASSWORD)\b\s*[:=]\s*['"`][^'"`\s]{8,}['"`]/i,
  },
  {
    name: 'hard-coded Razorpay live secret',
    re: /rzp_live_[A-Za-z0-9]{10,}/,
  },
  {
    name: 'hard-coded WhatsApp chat API token',
    re: /\b(?:wa_sandbox|whatsapp)[_-]?token\b\s*[:=]\s*['"`][^'"`\s]{8,}['"`]/i,
  },
];

/** Real local env files are gitignored and intentionally hold secrets. */
function isGitIgnored(relPath) {
  try {
    execFileSync('git', ['check-ignore', '-q', relPath], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function shouldRead(name, relPath) {
  if (skipFiles.has(name)) return false;
  if (isGitIgnored(relPath)) return false;
  if (name.startsWith('.env')) return true;
  const idx = relPath.lastIndexOf('.');
  return idx >= 0 && sourceExtensions.has(relPath.slice(idx));
}

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const rel = relative(root, full);
    if (skipDirs.has(entry) || rel.split(sep).some((p) => skipDirs.has(p))) continue;
    const stat = statSync(full);
    if (stat.isDirectory()) walk(full, files);
    else if (stat.isFile() && shouldRead(entry, rel)) files.push(full);
  }
  return files;
}

const findings = [];
for (const file of walk(root)) {
  const contents = readFileSync(file, 'utf8');
  for (const rule of rules) {
    const match = contents.match(rule.re);
    if (match) {
      findings.push({
        file: relative(root, file).replace(/\\/g, '/'),
        rule: rule.name,
        // Never print the matched value itself.
        line: contents.slice(0, match.index).split('\n').length,
      });
    }
  }
}

if (findings.length > 0) {
  console.error('Secret scan failed. Review these locations (values hidden):');
  for (const f of findings) console.error(`  ${f.file}:${f.line} — ${f.rule}`);
  process.exit(1);
}

console.log(`Secret scan passed: ${walk(root).length} files checked.`);
