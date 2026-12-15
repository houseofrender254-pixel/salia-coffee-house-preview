#!/usr/bin/env node
/**
 * Build the list of environment variables the Vercel deployment needs.
 *
 * The API reads everything from the environment, and there are a lot of
 * variables. Vercel's environment variable page takes them in bulk — paste
 * the lines, one `KEY=value` per line — so this script writes exactly those
 * lines, ready to paste.
 *
 *   node scripts/make-vercel-env.mjs
 *
 * The output holds the real secrets, so it is written to a gitignored file
 * (`backend/.env.vercel`) and never to the repository.
 */

import {readFileSync, writeFileSync} from 'node:fs';
import {join, resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = join(projectRoot, 'backend', '.env');
const outputPath = join(projectRoot, 'backend', '.env.vercel');

/** The variables the deployed API reads. */
const WANTED = [
  'NODE_ENV',
  'PORT',
  'DATABASE_URL',
  'DIRECT_URL',
  'JWT_SECRET',
  'JWT_ISSUER',
  'JWT_AUDIENCE',
  'ACCESS_TOKEN_TTL',
  'REFRESH_TOKEN_TTL',
  'REFRESH_REUSE_GRACE_MS',
  'COOKIE_SECURE',
  'COOKIE_SAMESITE',
  'COOKIE_DOMAIN',
  'CORS_ORIGINS',
  'FIREBASE_PROJECT_ID',
  'FIREBASE_CLIENT_EMAIL',
  'FIREBASE_PRIVATE_KEY',
  'FIREBASE_CHECK_REVOKED',
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_JWT_SECRET',
  'STORAGE_BUCKET',
  'ENABLE_GOOGLE',
  'ENABLE_APPLE',
  'ENABLE_PASSWORD',
  'ENABLE_EMAIL_LINK',
  'ENABLE_CODE',
  'ADMIN_EMAIL',
  'PASSWORD_MAX_ATTEMPTS',
  'PASSWORD_LOCK_MINUTES',
  'CODE_TTL',
  'CODE_MAX_ATTEMPTS',
  'RESEND_API_KEY',
  'RESEND_FROM',
  'SIGN_IN_LINK_TTL',
  'SITE_URL',
  'ACCOUNT_PATH',
];

const source = readFileSync(envPath, 'utf8');
const values = new Map();

for (const line of source.split(/\r?\n/)) {
  const match = /^([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line.trim());
  if (!match) continue;
  let value = match[2].trim();
  if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
  values.set(match[1], value);
}

const missing = [];
const lines = [];

for (const key of WANTED) {
  const value = values.get(key);
  if (value === undefined) {
    missing.push(key);
    continue;
  }
  if (value === '') {
    missing.push(`${key} (empty)`);
    continue;
  }
  lines.push(`${key}=${value}`);
}

writeFileSync(outputPath, `${lines.join('\n')}\n`);

console.log(`[vercel-env] ${lines.length} variable(s) written to ${outputPath}`);
if (missing.length) {
  console.log(`[vercel-env] still to fill in: ${missing.join(', ')}`);
}
