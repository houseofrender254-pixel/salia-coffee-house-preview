/**
 * Origin helpers for credentialed CORS and the CSRF guard.
 *
 * Allowed origins are exact matches — never a wildcard — because
 * `Access-Control-Allow-Credentials: true` is only valid alongside a specific
 * origin.
 */

function stripTrailingSlash(origin: string): string {
  return origin.replace(/\/+$/, '');
}

export function isAllowedOrigin(origin: string | undefined | null, allowed: readonly string[]): boolean {
  if (!origin) return false;
  return allowed.includes(stripTrailingSlash(origin));
}

/**
 * The value to put in `Access-Control-Allow-Origin`, or null when the origin
 * is not allowed (in which case no header is sent at all).
 */
export function corsOriginFor(requestOrigin: string | undefined | null, allowed: readonly string[]): string | null {
  if (!isAllowedOrigin(requestOrigin, allowed)) return null;
  return stripTrailingSlash(requestOrigin as string);
}

/**
 * The origin a CSRF check should trust. Browsers send `Origin` on every
 * state-changing request; some older clients send only `Referer`.
 */
export function requestOrigin(headers: {
  get(name: string): string | null | undefined;
}): string | null {
  const origin = headers.get('origin');
  if (origin && origin !== 'null') return stripTrailingSlash(origin);
  const referer = headers.get('referer');
  if (!referer) return null;
  try {
    return stripTrailingSlash(new URL(referer).origin);
  } catch {
    return null;
  }
}
