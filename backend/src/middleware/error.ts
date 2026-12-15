import {deleteCookie} from 'hono/cookie';
import type {Context, ErrorHandler, NotFoundHandler} from 'hono';
import type {ContentfulStatusCode} from 'hono/utils/http-status';
import {AppError, isAppError} from '../lib/errors.js';
import {ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME, cookieAttributes} from '../lib/cookies.js';
import type {Config} from '../config.js';

/** Every error leaves the API in the same shape. */
function errorBody(code: string, message: string, details?: {path: string; message: string}[]) {
  return details && details.length > 0 ? {error: {code, message, details}} : {error: {code, message}};
}

export function createErrorHandler(config: Config): ErrorHandler {
  return (error, c) => {
    if (isAppError(error)) {
      if (error.clearSession) {
        clearSessionCookies(c, config);
      }
      return c.json(errorBody(error.code, error.message, error.details), error.status as ContentfulStatusCode);
    }

    console.error('[salia-api] unhandled error', error);
    return c.json(errorBody('internal', 'Something went wrong. Please try again.'), 500);
  };
}

export function clearSessionCookies(c: Context, config: Config): void {
  const attributes = cookieAttributes(config, '/');
  deleteCookie(c, ACCESS_COOKIE_NAME, attributes);
  deleteCookie(c, REFRESH_COOKIE_NAME, attributes);
}

export const notFoundHandler: NotFoundHandler = c =>
  c.json(errorBody('not_found', 'That endpoint does not exist.'), 404);
