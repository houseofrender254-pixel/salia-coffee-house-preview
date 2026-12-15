import type {Config} from '../config.js';

export const ACCESS_COOKIE_NAME = 'salia_at';
export const REFRESH_COOKIE_NAME = 'salia_rt';

export interface CookieAttributes {
  path: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'Lax' | 'Strict' | 'None';
  domain?: string;
}

/**
 * The attributes used for BOTH setting and deleting a cookie.
 *
 * Deleting a cookie with different attributes than it was set with silently
 * fails, so both paths must use this one function.
 */
export function cookieAttributes(config: Config, path = '/'): CookieAttributes {
  const attributes: CookieAttributes = {
    path,
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
  };
  if (config.cookieDomain) attributes.domain = config.cookieDomain;
  return attributes;
}
