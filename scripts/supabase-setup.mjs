#!/usr/bin/env node
/**
 * Pull the Supabase configuration into the project, using the Supabase CLI.
 *
 *   npm run supabase:setup            write the keys into backend/.env and site-config.js
 *   npm run supabase:setup -- --migrate   …and apply the Prisma migrations
 *
 * It reads the project's access token from, in order:
 *
 *   1. the SUPABASE_ACCESS_TOKEN environment variable
 *   2. SUPABASE_ACCESS_TOKEN in backend/.env
 *   3. the token the CLI stores itself (~/.supabase/access-token)
 *
 * and writes:
 *
 *   backend/.env   DATABASE_URL, DIRECT_URL, SUPABASE_URL, SUPABASE_ANON_KEY,
 *                  SUPABASE_SERVICE_ROLE_KEY, SUPABASE_JWT_SECRET
 *   site-config.js supabaseUrl and supabaseAnonKey, for the browser
 *
 * The database password is the one value the CLI cannot read back, so it is
 * taken from --db-password, from the environment, or from a DATABASE_URL that
 * already works. `--set-db-password` changes it on the project instead; that
 * also changes it for anything else using the password, so it is never done
 * without being asked for.
 */

import {spawn} from 'node:child_process';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = join(projectRoot, 'backend');
const envFile = join(backendDir, '.env');
const siteConfigFile = join(projectRoot, 'site-config.js');

const CLI_VERSION = process.env.SUPABASE_CLI_VERSION ?? '3.6.0';

const args = process.argv.slice(2);
const wantsMigrate = args.includes('--migrate');
const setDbPassword = readFlag('--set-db-password');
const dbPasswordArg = readFlag('--db-password');
const projectRefArg = readFlag('--project-ref');
const tokenArg = readFlag('--token');

/** Read `--flag value` or `--flag=value` from the command line. */
function readFlag(name) {
  const inline = args.find(argument => argument.startsWith(`${name}=`));
  if (inline) return inline.slice(name.length + 1);
  const index = args.indexOf(name);
  if (index !== -1 && args[index + 1] && !args[index + 1].startsWith('--')) return args[index + 1];
  return undefined;
}

/** Read one key from backend/.env. */
function readEnvValue(key) {
  if (!existsSync(envFile)) return undefined;
  const match = new RegExp(`^${key}\\s*=\\s*"?([^"\\n]*)"?`, 'm').exec(readFileSync(envFile, 'utf8'));
  const value = match?.[1]?.trim();
  return value || undefined;
}

/** Write one key into backend/.env, leaving every other line untouched. */
function writeEnvValue(key, value) {
  if (!existsSync(envFile)) {
    console.error(`[supabase] ${envFile} does not exist. Copy backend/.env.example to backend/.env first.`);
    process.exit(1);
  }
  const line = `${key}="${value}"`;
  const source = readFileSync(envFile, 'utf8');
  const pattern = new RegExp(`^${key}\\s*=.*$`, 'm');
  const next = pattern.test(source) ? source.replace(pattern, line) : `${source.replace(/\s*$/, '')}\n${line}\n`;
  writeFileSync(envFile, next);
}

/** The access token, from the environment, from backend/.env or from the CLI's own store. */
function resolveToken() {
  if (tokenArg) return tokenArg;
  const fromEnv = process.env.SUPABASE_ACCESS_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  const fromFile = readEnvValue('SUPABASE_ACCESS_TOKEN');
  if (fromFile && !fromFile.includes('YOUR_')) return fromFile;
  const stored = join(process.env.USERPROFILE ?? '', '.supabase', 'access-token');
  if (existsSync(stored)) {
    const token = readFileSync(stored, 'utf8').trim();
    if (token) return token;
  }
  return null;
}

/** Run the Supabase CLI and return its stdout. */
function runCli(cliArgs) {
  return new Promise((resolvePromise, rejectPromise) => {
    const npxCli = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npx-cli.js');
    const command = existsSync(npxCli) ? process.execPath : process.platform === 'win32' ? 'npx.cmd' : 'npx';
    const commandArgs = existsSync(npxCli)
      ? [npxCli, '-y', `supabase@${CLI_VERSION}`, ...cliArgs]
      : ['-y', `supabase@${CLI_VERSION}`, ...cliArgs];

    const child = spawn(command, commandArgs, {
      cwd: projectRoot,
      shell: !existsSync(npxCli),
      env: {...process.env, SUPABASE_ACCESS_TOKEN: token ?? ''},
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => (stdout += chunk));
    child.stderr.on('data', chunk => (stderr += chunk));
    child.on('error', rejectPromise);
    child.on('close', code => {
      if (code === 0) resolvePromise(stdout);
      else rejectPromise(new Error(stderr.trim() || stdout.trim() || `the CLI exited with code ${code}`));
    });
  });
}

/** Run the CLI and parse its JSON output. */
async function runCliJson(cliArgs) {
  const output = await runCli([...cliArgs, '--output', 'json']);
  try {
    return JSON.parse(output);
  } catch {
    throw new Error(`Could not read the CLI's JSON output:\n${output}`);
  }
}

/** Run one of the backend's npm scripts. */
function runNpm(scriptName) {
  return new Promise((resolvePromise, rejectPromise) => {
    const npmCli = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
    if (!existsSync(npmCli)) {
      rejectPromise(new Error('Could not find npm-cli.js next to node.'));
      return;
    }
    const child = spawn(process.execPath, [npmCli, 'run', scriptName], {
      cwd: backendDir,
      stdio: 'inherit',
    });
    child.on('error', rejectPromise);
    child.on('close', code => {
      if (code === 0) resolvePromise();
      else rejectPromise(new Error(`npm run ${scriptName} exited with code ${code}`));
    });
  });
}

/** Write a value into the exported const in site-config.js. */
function writeSiteConfig(name, value) {
  const source = readFileSync(siteConfigFile, 'utf8');
  const pattern = new RegExp(`(export const ${name} = )('[^']*'|"[^"]*")`);
  if (!pattern.test(source)) {
    console.error(`[supabase] site-config.js has no "export const ${name}" to update.`);
    return;
  }
  writeFileSync(siteConfigFile, source.replace(pattern, `$1'${value}'`));
}

/** The password from whatever source is available. */
function resolveDbPassword() {
  const candidates = [
    dbPasswordArg,
    setDbPassword,
    process.env.SUPABASE_DB_PASSWORD,
    readEnvValue('SUPABASE_DB_PASSWORD'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (!candidate.includes('YOUR_')) return candidate;
  }
  const existing = readEnvValue('DATABASE_URL');
  const match = existing && /^postgres(?:ql)?:\/\/[^:]+:([^@]+)@/.exec(existing);
  return match ? decodeURIComponent(match[1]) : undefined;
}

const token = resolveToken();

if (!token) {
  console.error(
    [
      '[supabase] No access token found.',
      '',
      '  Run "npx supabase login" in your terminal (it opens a browser), or',
      '  set SUPABASE_ACCESS_TOKEN to a personal access token from',
      '  https://supabase.com/dashboard/account/tokens',
      '',
    ].join('\n'),
  );
  process.exit(1);
}

const projectRef = projectRefArg ?? readEnvValue('SUPABASE_PROJECT_REF');if (!projectRef || !/^[a-z]{20}$/.test(projectRef)) {
  console.error('[supabase] Set SUPABASE_PROJECT_REF in backend/.env (or pass --project-ref <ref>).');
  process.exit(1);
}

console.log(`[supabase] reading the configuration for ${projectRef}…`);

const projects = await runCliJson(['projects', 'list']);
const project = (Array.isArray(projects) ? projects : []).find(entry => entry.id === projectRef);
if (!project) {
  console.error(`[supabase] The token cannot see the project ${projectRef}.`);
  process.exit(1);
}
console.log(`[supabase] project "${project.name}" — ${project.region} (${project.status})`);

const apiKeys = await runCliJson(['projects', 'api-keys', `--remote=${projectRef}`, '--reveal']);
const keyList = Array.isArray(apiKeys) ? apiKeys : apiKeys.api_keys ?? [];

/** Find a key by the words in its name. */
function findKey(...words) {
  const entry = keyList.find(item =>
    words.some(word => String(item.name ?? item.type ?? '').toLowerCase().includes(word)),
  );
  if (!entry) return undefined;
  return entry.api_key ?? entry.key ?? entry.value ?? undefined;
}

const anonKey = findKey('anon');
const serviceRoleKey = findKey('service_role', 'service role');
const jwtSecret = findKey('jwt');

if (!anonKey || !serviceRoleKey) {
  console.error('[supabase] The CLI did not return the anon and service-role keys.');
  process.exit(1);
}

const region = project.region;
const password = resolveDbPassword();
const supabaseUrl = `https://${projectRef}.supabase.co`;

if (setDbPassword) {
  console.log('[supabase] setting the database password on the project…');
  const response = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/password`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({password: setDbPassword}),
  });
  if (!response.ok) {
    console.error(`[supabase] setting the password failed: ${response.status} ${await response.text()}`);
    process.exit(1);
  }
  console.log('[supabase] the password was changed. Every other client using it needs the new one too.');
}

if (password) {
  const encoded = encodeURIComponent(password);
  writeEnvValue(
    'DATABASE_URL',
    `postgresql://postgres.${projectRef}:${encoded}@aws-0-${region}.pooler.supabase.com:5432/postgres?sslmode=require&pgbouncer=true&connection_limit=5`,
  );
  writeEnvValue(
    'DIRECT_URL',
    `postgresql://postgres.${projectRef}:${encoded}@db.${projectRef}.supabase.co:5432/postgres?sslmode=require`,
  );
  writeEnvValue('SUPABASE_DB_PASSWORD', password);
  console.log('[supabase] wrote DATABASE_URL, DIRECT_URL and SUPABASE_DB_PASSWORD.');
} else {
  console.log('[supabase] no database password available — DATABASE_URL was left as it is.');
  console.log('[supabase] pass --db-password <password> (or --set-db-password) to fill it in.');
}

writeEnvValue('SUPABASE_URL', supabaseUrl);
writeEnvValue('SUPABASE_ANON_KEY', anonKey);
writeEnvValue('SUPABASE_SERVICE_ROLE_KEY', serviceRoleKey);
if (jwtSecret) writeEnvValue('SUPABASE_JWT_SECRET', jwtSecret);
console.log('[supabase] wrote SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY.');

writeSiteConfig('supabaseUrl', supabaseUrl);
writeSiteConfig('supabaseAnonKey', anonKey);
console.log('[supabase] wrote supabaseUrl and supabaseAnonKey into site-config.js.');

if (wantsMigrate) {
  if (!password) {
    console.error('[supabase] migrations need the database password. Pass --db-password and run it again.');
    process.exit(1);
  }
  console.log('[supabase] applying the Prisma migrations…');
  await runNpm('db:migrate');
  await runNpm('db:seed');
  console.log('[supabase] the migrations and the seed are applied.');
}

console.log('');
console.log('[supabase] done. Still to do by hand:');
console.log('  - the Firebase web configuration in site-config.js and the Firebase service account in backend/.env');
console.log('  - npm run db:seed, to load the three loyalty tiers');
