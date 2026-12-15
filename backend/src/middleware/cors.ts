import type {MiddlewareHandler} from 'hono';
import {corsOriginFor} from '../lib/origin.js';

const ALLOWED_METHODS = 'GET, POST, PATCH, DELETE, OPTIONS';
const ALLOWED_HEADERS = 'Content-Type, Authorization, X-Requested-With';

/**
 * Credentialed CORS with an exact-origin allowlist.
 *
 * `Access-Control-Allow-Credentials: true` is only valid alongside a specific
 * origin, so the allowlist is echoed back — never `*`. A request from an
 * unlisted origin gets no CORS headers at all and the browser blocks it.
 */
export function corsMiddleware(allowedOrigins: readonly string[]): MiddlewareHandler {
  return async (c, next) => {
    const allowed = corsOriginFor(c.req.header('origin'), allowedOrigins);

    if (allowed) {
      c.header('Access-Control-Allow-Origin', allowed);
      c.header('Access-Control-Allow-Credentials', 'true');
      c.header('Access-Control-Allow-Methods', ALLOWED_METHODS);
      c.header('Access-Control-Allow-Headers', ALLOWED_HEADERS);
      c.header('Access-Control-Max-Age', '600');
    }
    // Without this a CDN could serve one origin's ACAO to everybody.
    c.header('Vary', 'Origin');

    if (c.req.method === 'OPTIONS') {
      return c.body(null, allowed ? 204 : 403);
    }

    await next();
  };
}
