import {jwtVerify, SignJWT, type JWTPayload} from 'jose';
import {AppError} from './errors.js';

export const ACCESS_TOKEN_TYPE = 'access';
export const ACCESS_TOKEN_VERSION = 1;

export interface AccessClaims {
  /** User id. */
  sub: string;
  /** Session id — lets us revoke access immediately. */
  sid: string;
  /** Rotation family id. */
  fam: string;
  email: string | null;
  typ: typeof ACCESS_TOKEN_TYPE;
  ver: number;
}

export interface SignAccessTokenInput {
  userId: string;
  sessionId: string;
  familyId: string;
  email: string | null;
}

export interface TokenOptions {
  secret: string;
  issuer: string;
  audience: string;
  ttlSeconds: number;
  /** Injectable clock, so tests do not depend on wall time. */
  now?: Date;
}

export function signingKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

/** The claim set. Pure, so it can be asserted directly in tests. */
export function buildAccessClaims(input: SignAccessTokenInput): Record<string, unknown> {
  return {
    sub: input.userId,
    sid: input.sessionId,
    fam: input.familyId,
    email: input.email,
    typ: ACCESS_TOKEN_TYPE,
    ver: ACCESS_TOKEN_VERSION,
  };
}

export async function signAccessToken(
  input: SignAccessTokenInput,
  options: TokenOptions,
): Promise<{token: string; expiresAt: Date}> {
  const now = options.now ?? new Date();
  const expiresAt = new Date(now.getTime() + options.ttlSeconds * 1000);
  const token = await new SignJWT(buildAccessClaims(input))
    .setProtectedHeader({alg: 'HS256', typ: 'JWT'})
    .setIssuer(options.issuer)
    .setAudience(options.audience)
    .setSubject(input.userId)
    .setJti(crypto.randomUUID())
    .setIssuedAt(Math.floor(now.getTime() / 1000))
    .setNotBefore(Math.floor(now.getTime() / 1000) - 5)
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(signingKey(options.secret));
  return {token, expiresAt};
}

/**
 * Verify an access token.
 *
 * `algorithms: ['HS256']` is pinned on purpose: without it an attacker could
 * present an HS384 token (alg-confusion) or an unsigned token.
 */
export async function verifyAccessToken(token: string, options: TokenOptions): Promise<AccessClaims> {
  let payload: JWTPayload;
  try {
    const verified = await jwtVerify(token, signingKey(options.secret), {
      algorithms: ['HS256'],
      issuer: options.issuer,
      audience: options.audience,
      clockTolerance: 5,
    });
    payload = verified.payload;
  } catch (cause) {
    throw new AppError('unauthenticated', 'Your session is no longer valid. Please sign in again.', {cause});
  }

  if (payload.typ !== ACCESS_TOKEN_TYPE || payload.ver !== ACCESS_TOKEN_VERSION) {
    throw new AppError('unauthenticated', 'Your session is no longer valid. Please sign in again.');
  }
  if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string' || typeof payload.fam !== 'string') {
    throw new AppError('unauthenticated', 'Your session is no longer valid. Please sign in again.');
  }

  return {
    sub: payload.sub,
    sid: payload.sid,
    fam: payload.fam,
    email: typeof payload.email === 'string' ? payload.email : null,
    typ: ACCESS_TOKEN_TYPE,
    ver: ACCESS_TOKEN_VERSION,
  };
}
