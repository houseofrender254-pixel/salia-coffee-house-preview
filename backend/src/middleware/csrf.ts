import type {MiddlewareHandler} from 'hono';
import {isAllowedOrigin} from '../lib/origin.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF guard for cookie-authenticated state changes.
 *
 * Browsers attach `Origin` to every cross-site POST/PATCH/PUT/DELETE, so a
 * request whose origin is not on the allowlist is rejected. A request with no
 * `Origin` and no `Referer` cannot carry ambient cookies from a browser, so it
 * is treated as a non-browser client (curl, a server-to-server call) and
 * allowed through.
 */
export function csrfMiddleware(allowedOrigins: readonly string[]): MiddlewareHandler {
  return async (c, next) => {
    if (!SAFE_METHODS.has(c.req.method)) {
      const rawOrigin = c.req.header('origin');

      // A sandboxed iframe sends the literal string "null" — never allow it.
      if (rawOrigin === 'null') {
        return c.json(
          {error: {code: 'forbidden', message: 'This request was blocked. Please reload the page and try again.'}},
          403,
        );
      }

      const origin = rawOrigin ?? refererOrigin(c.req.header('referer'));

      if (origin !== null && !isAllowedOrigin(origin, allowedOrigins)) {
        return c.json(
          {error: {code: 'forbidden', message: 'This request was blocked. Please reload the page and try again.'}},
          403,
        );
      }
    }

    await next();
  };
}

function refererOrigin(referer: string | undefined): string | null {
  if (!referer) return null;
  try {
    return new URL(referer).origin.replace(/\/+$/, '');
  } catch {
    return null;
  }
}
