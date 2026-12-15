#!/usr/bin/env node
/**
 * The local development stack for SALIA.
 *
 *   npm run dev        the API and the site together
 *   npm run dev:site   just the site (served from the repository root)
 *   npm run dev:api    just the API (the backend's own watch mode)
 *
 * The site is served from the repository root so that the paths in the HTML
 * match the paths in production — `/account/` is `/account/index.html`, and
 * the module scripts load with the same relative URLs they use live.
 *
 * Everything under `/api` is proxied to the backend, so the browser only ever
 * talks to one origin. That keeps the session cookie working: `SameSite=Lax`
 * is sent on same-origin requests, and the API's CORS and CSRF allowlists
 * already list http://localhost:5173.
 */

import {createServer, request as httpRequest} from 'node:http';
import {spawn} from 'node:child_process';
import {createReadStream, existsSync, readFileSync, statSync} from 'node:fs';
import {extname, join, normalize, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const projectRoot = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const backendDir = join(projectRoot, 'backend');

const args = process.argv.slice(2);
const siteOnly = args.includes('--site-only');
const apiOnly = args.includes('--api-only');

/** The site port. 5173 is on the API's CORS allowlist. */
const sitePort = Number(process.env.SITE_PORT ?? 5173);

/** The API port, taken from backend/.env so the two never drift apart. */
const apiPort = Number(process.env.API_PORT ?? readEnvValue('PORT') ?? 8787);

const API_PREFIX = '/api';

/**
 * Paths that are never served. The backend holds the secrets and the
 * migrations; `supabase/` holds the Edge Function. Neither is site content.
 */
const BLOCKED_SEGMENTS = new Set(['.git', 'node_modules', 'backend', 'supabase', 'scripts']);

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.pdf': 'application/pdf',
};

/** Read one key from backend/.env. Placeholders and empty values count as unset. */
function readEnvValue(key) {
  const file = join(backendDir, '.env');
  if (!existsSync(file)) return undefined;
  const match = new RegExp(`^${key}\\s*=\\s*"?([^"\\n]*)"?`, 'm').exec(readFileSync(file, 'utf8'));
  const value = match?.[1]?.trim();
  if (!value || value.includes('YOUR_')) return undefined;
  return value;
}

/**
 * Map a request path onto a file in the repository root.
 *
 * Returns null when the path escapes the root or lands on a blocked
 * directory, and a redirect target when a directory is missing its trailing
 * slash (without it, relative URLs inside the page resolve one level up).
 */
function resolveTarget(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  const relative = normalize(decoded).replace(/^[/\\]+/, '');
  const segments = relative.split(/[/\\]+/).filter(Boolean);
  if (segments.some(segment => segment.startsWith('.') || BLOCKED_SEGMENTS.has(segment))) return null;

  const base = join(projectRoot, relative);
  if (!resolve(base).startsWith(projectRoot)) return null;

  if (existsSync(base) && statSync(base).isFile()) return base;
  if (existsSync(join(base, 'index.html'))) {
    return pathname.endsWith('/') ? join(base, 'index.html') : {redirect: `${pathname}/`};
  }
  if (!extname(relative) && existsSync(`${base}.html`)) return `${base}.html`;

  return null;
}

/**
 * Take the redirect out of a page.
 *
 * Every page in this repository forwards to the live website, so that a
 * GitHub Pages visit lands on the real site. That would take the browser away
 * from the local server the moment it loaded, which is no use while working
 * on the pages themselves — so the forward is removed in the served copy.
 * The files on disk are never changed.
 */
function localizeHtml(source) {
  return source
    .replace(/<meta[^>]+http-equiv=["']?refresh["']?[^>]*>/gi, '')
    .replace(/<script[^>]*>[^<]*location\.replace[^<]*<\/script>/gi, '<!-- the forward to the live site is disabled in local development -->');
}

/** Send one file with the right content type and no caching. */
function sendFile(res, file) {
  const type = CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';

  if (type.startsWith('text/html')) {
    const body = Buffer.from(localizeHtml(readFileSync(file, 'utf8')), 'utf8');
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
    });
    res.end(body);
    return;
  }

  const stat = statSync(file);
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': stat.size,
    'Cache-Control': 'no-store',
  });
  createReadStream(file).pipe(res);
}

/** Forward an API request to the backend, unchanged apart from the Host header. */
function proxyToApi(req, res) {
  const upstream = httpRequest(
    {
      host: '127.0.0.1',
      port: apiPort,
      method: req.method,
      path: req.url,
      headers: {...req.headers, host: `localhost:${apiPort}`},
    },
    upstreamRes => {
      res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
      upstreamRes.pipe(res);
    },
  );

  upstream.on('error', error => {
    if (res.headersSent) {
      res.end();
      return;
    }
    res.writeHead(502, {'Content-Type': 'application/json; charset=utf-8'});
    res.end(
      JSON.stringify({
        error: {
          code: 'api_unreachable',
          message: `The API is not answering on http://localhost:${apiPort}. Start it with "npm run dev:api". (${error.code ?? error.message})`,
        },
      }),
    );
  });

  req.pipe(upstream);
}

/** The static site, plus the API proxy. */
function createSiteServer() {
  return createServer((req, res) => {
    const {pathname} = new URL(req.url ?? '/', 'http://localhost');

    if (pathname === API_PREFIX || pathname.startsWith(`${API_PREFIX}/`)) {
      proxyToApi(req, res);
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, {Allow: 'GET, HEAD'});
      res.end();
      return;
    }

    const target = resolveTarget(pathname);
    if (target === null) {
      res.writeHead(404, {'Content-Type': 'text/html; charset=utf-8'});
      res.end('<!doctype html><meta charset="utf-8"><title>Not found</title><h1>404 — not found</h1>');
      return;
    }
    if (typeof target === 'object') {
      res.writeHead(301, {Location: target.redirect});
      res.end();
      return;
    }

    sendFile(res, target);
  });
}

/** Start the backend in watch mode and return the child process. */
function startApi() {
  const tsx = join(backendDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  if (!existsSync(tsx)) {
    console.error('[dev] backend/node_modules is missing. Run "npm install" in backend/ first.');
    return null;
  }

  // tsx is run directly rather than through npm, so the child needs no shell.
  const child = spawn(process.execPath, [tsx, 'watch', 'src/index.ts'], {
    cwd: backendDir,
    stdio: 'inherit',
  });

  child.on('exit', code => {
    if (code !== 0 && code !== null) console.error(`[dev] the API stopped with exit code ${code}.`);
  });

  return child;
}

/** Report what the API can and cannot do, once it has answered. */
async function reportHealth() {
  try {
    const response = await fetch(`http://127.0.0.1:${apiPort}${API_PREFIX}/health`);
    const body = await response.text();
    console.log(`[dev] API health: ${response.status} ${body}`);
  } catch {
    console.log(`[dev] API health: not answering yet on http://localhost:${apiPort}.`);
  }
}

const apiChild = apiOnly ? startApi() : null;

if (!apiOnly) {
  const server = createSiteServer();
  server.listen(sitePort, () => {
    console.log(`[dev] site:  http://localhost:${sitePort}`);
    console.log(`[dev] api:   http://localhost:${apiPort}${API_PREFIX} (proxied through the site)`);
  });
}

if (!siteOnly) {
  startApi();
  setTimeout(reportHealth, 2500);
}

const shutdown = () => {
  if (apiChild && !apiChild.killed) apiChild.kill();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
