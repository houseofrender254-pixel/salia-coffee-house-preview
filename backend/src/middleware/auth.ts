import {getCookie} from 'hono/cookie';
import type {MiddlewareHandler} from 'hono';
import {AppError} from '../lib/errors.js';
import {verifyAccessToken} from '../lib/jwt.js';
import {ACCESS_COOKIE_NAME} from '../lib/cookies.js';
import {requireActiveSession, type SessionServiceDeps} from '../services/session.service.js';
import type {Store} from '../store/store.js';
import type {AccountSession, AccountUser} from '../types.js';

export interface AuthDeps {
  store: Store;
  sessions: SessionServiceDeps;
}

/**
 * Require a valid session.
 *
 * The access token is stateless, but the session row is checked on every
 * request so a logout takes effect immediately rather than at token expiry.
 */
export function requireAuth(deps: AuthDeps): MiddlewareHandler {
  return async (c, next) => {
    const token = readAccessToken(c.req.header('authorization'), getCookie(c, ACCESS_COOKIE_NAME));
    if (!token) {
      throw new AppError('unauthenticated', 'Please sign in to continue.');
    }

    const claims = await verifyAccessToken(token, {
      secret: deps.sessions.config.jwtSecret,
      issuer: deps.sessions.config.jwtIssuer,
      audience: deps.sessions.config.jwtAudience,
      ttlSeconds: deps.sessions.config.accessTokenTtl,
    });

    const session = await requireActiveSession(deps.sessions, claims.sid);
    const user = await deps.store.findUserById(claims.sub);
    if (!user) {
      throw new AppError('unauthenticated', 'Your session is no longer valid. Please sign in again.');
    }

    c.set('user', user);
    c.set('session', session);
    await next();
  };
}

function readAccessToken(authorization: string | undefined, cookie: string | undefined): string | undefined {
  if (authorization?.startsWith('Bearer ')) {
    const value = authorization.slice('Bearer '.length).trim();
    if (value) return value;
  }
  return cookie || undefined;
}

/**
 * Attach the user when a valid session is present, but never require one.
 *
 * Enquiries may be sent by a guest, and a signed-in customer's enquiry should
 * be linked to their account. A missing or expired session is therefore
 * ignored rather than rejected.
 */
export function optionalAuth(deps: AuthDeps): MiddlewareHandler {
  return async (c, next) => {
    const token = readAccessToken(c.req.header('authorization'), getCookie(c, ACCESS_COOKIE_NAME));
    if (!token) {
      await next();
      return;
    }

    try {
      const claims = await verifyAccessToken(token, {
        secret: deps.sessions.config.jwtSecret,
        issuer: deps.sessions.config.jwtIssuer,
        audience: deps.sessions.config.jwtAudience,
        ttlSeconds: deps.sessions.config.accessTokenTtl,
      });

      const session = await requireActiveSession(deps.sessions, claims.sid);
      const user = await deps.store.findUserById(claims.sub);
      if (user) {
        c.set('viewer', user);
        c.set('session', session);
      }
    } catch {
      // An expired token is not an error here — the request simply proceeds
      // as a guest enquiry.
    }

    await next();
  };
}

export type {AccountSession, AccountUser};
