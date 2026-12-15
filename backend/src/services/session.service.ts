import type {Config} from '../config.js';
import {AppError} from '../lib/errors.js';
import {signAccessToken} from '../lib/jwt.js';
import {randomRefreshToken, sha256Hex} from '../lib/tokens.js';
import type {Store} from '../store/store.js';
import type {AccountSession} from '../types.js';

export interface SessionServiceDeps {
  store: Store;
  config: Config;
  /** Injectable clock so the rotation rules can be tested deterministically. */
  now?: () => Date;
}

export interface IssuedSession {
  session: AccountSession;
  accessToken: string;
  accessTokenExpiresAt: Date;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

export interface ClientContext {
  userAgent: string | null;
  ip: string | null;
}

function now(deps: SessionServiceDeps): Date {
  return deps.now ? deps.now() : new Date();
}

/** Create a brand-new session: one session row, one refresh token, one JWT. */
export async function issueSession(
  deps: SessionServiceDeps,
  input: {userId: string; email: string | null} & ClientContext,
): Promise<IssuedSession> {
  const at = now(deps);
  const refreshToken = randomRefreshToken();
  const refreshTokenHash = sha256Hex(refreshToken);
  const refreshTokenExpiresAt = new Date(at.getTime() + deps.config.refreshTokenTtl * 1000);

  const session = await deps.store.createSession({
    userId: input.userId,
    familyId: crypto.randomUUID(),
    refreshTokenHash,
    expiresAt: refreshTokenExpiresAt,
    userAgent: input.userAgent,
    ip: input.ip,
  });

  const {token, expiresAt} = await signAccessToken(
    {
      userId: input.userId,
      sessionId: session.id,
      familyId: session.familyId,
      email: input.email,
    },
    {
      secret: deps.config.jwtSecret,
      issuer: deps.config.jwtIssuer,
      audience: deps.config.jwtAudience,
      ttlSeconds: deps.config.accessTokenTtl,
      now: at,
    },
  );

  return {
    session,
    accessToken: token,
    accessTokenExpiresAt: expiresAt,
    refreshToken,
    refreshTokenExpiresAt: refreshTokenExpiresAt,
  };
}

/**
 * Rotate a refresh token.
 *
 * The presented token is looked up by hash. If it is not the current hash but
 * matches the previous one, the token was replayed — either by a thief or by
 * two tabs refreshing at once. A short grace window treats the second case as
 * benign; outside it, the whole session family is revoked.
 */
export async function rotateSession(
  deps: SessionServiceDeps,
  input: {refreshToken: string | null | undefined} & ClientContext,
): Promise<IssuedSession> {
  const at = now(deps);

  if (!input.refreshToken) {
    throw new AppError('unauthenticated', 'Your session has expired. Please sign in again.', {clearSession: true});
  }

  const hash = sha256Hex(input.refreshToken);
  let session = await deps.store.findSessionByRefreshHash(hash);

  if (!session) {
    const previous = await deps.store.findSessionByPreviousRefreshHash(hash);
    if (!previous) {
      throw new AppError('unauthenticated', 'Your session has expired. Please sign in again.', {clearSession: true});
    }
    const withinGrace =
      previous.rotatedAt !== null &&
      at.getTime() - previous.rotatedAt.getTime() <= deps.config.refreshReuseGraceMs;
    if (!withinGrace) {
      await deps.store.revokeSessionFamily(previous.familyId, at);
      throw new AppError('unauthenticated', 'Your session was ended for security reasons. Please sign in again.', {
        clearSession: true,
      });
    }
    // Benign double refresh — continue rotating from the current row.
    session = previous;
  }

  if (session.status !== 'ACTIVE') {
    throw new AppError('unauthenticated', 'Your session has expired. Please sign in again.', {clearSession: true});
  }
  if (session.expiresAt.getTime() <= at.getTime()) {
    throw new AppError('unauthenticated', 'Your session has expired. Please sign in again.', {clearSession: true});
  }

  return rotateRow(deps, session, at);
}

/**
 * Swap the stored hash for a fresh one and mint a matching access token.
 *
 * The update is optimistic: it only applies when the row still holds the hash
 * we read. If another request rotated first, we re-read and try again.
 */
async function rotateRow(
  deps: SessionServiceDeps,
  session: AccountSession,
  at: Date,
): Promise<IssuedSession> {
  let current = session;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const refreshToken = randomRefreshToken();
    const refreshTokenHash = sha256Hex(refreshToken);
    const refreshTokenExpiresAt = new Date(at.getTime() + deps.config.refreshTokenTtl * 1000);

    const rotated = await deps.store.rotateSession(current.id, current.refreshTokenHash, {
      refreshTokenHash,
      previousRefreshTokenHash: current.refreshTokenHash,
      rotatedAt: at,
      lastUsedAt: at,
      expiresAt: refreshTokenExpiresAt,
    });

    if (rotated) {
      const {token, expiresAt} = await signAccessToken(
        {
          userId: current.userId,
          sessionId: current.id,
          familyId: current.familyId,
          email: null,
        },
        {
          secret: deps.config.jwtSecret,
          issuer: deps.config.jwtIssuer,
          audience: deps.config.jwtAudience,
          ttlSeconds: deps.config.accessTokenTtl,
          now: at,
        },
      );
      return {
        session: current,
        accessToken: token,
        accessTokenExpiresAt: expiresAt,
        refreshToken,
        refreshTokenExpiresAt: refreshTokenExpiresAt,
      };
    }

    // Someone else rotated the row between our read and our write.
    const fresh = await deps.store.findSessionById(current.id);
    if (!fresh || fresh.status !== 'ACTIVE') {
      throw new AppError('unauthenticated', 'Your session has expired. Please sign in again.', {clearSession: true});
    }
    current = fresh;
  }

  throw new AppError('unauthenticated', 'Your session has expired. Please sign in again.', {clearSession: true});
}

/** Load a session and make sure it is still usable. */
export async function requireActiveSession(
  deps: SessionServiceDeps,
  sessionId: string,
): Promise<AccountSession> {
  const session = await deps.store.findSessionById(sessionId);
  const at = now(deps);
  if (!session || session.status !== 'ACTIVE' || session.expiresAt.getTime() <= at.getTime()) {
    throw new AppError('unauthenticated', 'Your session is no longer valid. Please sign in again.');
  }
  return session;
}

/** Revoke one session (logout). */
export async function revokeSession(deps: SessionServiceDeps, sessionId: string): Promise<void> {
  const session = await deps.store.findSessionById(sessionId);
  if (!session) return;
  await deps.store.updateSession(sessionId, {status: 'REVOKED', revokedAt: now(deps)});
}
