import {beforeEach, describe, expect, it} from 'vitest';
import {issueSession, rotateSession, requireActiveSession, revokeSession} from '../src/services/session.service.js';
import {sha256Hex} from '../src/lib/tokens.js';
import {AppError} from '../src/lib/errors.js';
import {FakeStore} from './helpers/fake-store.js';
import {testConfig} from './helpers/env.js';

function deps(clock: {now: Date}) {
  const store = new FakeStore();
  const config = testConfig();
  return {
    store,
    deps: {
      store,
      config,
      now: () => clock.now,
    },
  };
}

describe('sessions', () => {
  let clock: {now: Date};
  let store: FakeStore;
  let service: ReturnType<typeof deps>['deps'];

  beforeEach(() => {
    clock = {now: new Date('2026-01-01T00:00:00Z')};
    const built = deps(clock);
    store = built.store;
    service = built.deps;
  });

  it('creates a session with a hashed refresh token', async () => {
    const issued = await issueSession(service, {userId: 'user-1', email: 'ada@example.com', userAgent: null, ip: null});

    expect(store.sessions).toHaveLength(1);
    expect(store.sessions[0]!.refreshTokenHash).toBe(sha256Hex(issued.refreshToken));
    expect(store.sessions[0]!.refreshTokenHash).not.toBe(issued.refreshToken);
    expect(issued.accessTokenExpiresAt.getTime()).toBe(clock.now.getTime() + 900_000);
  });

  it('rotates the stored hash and keeps the family', async () => {
    const issued = await issueSession(service, {userId: 'user-1', email: null, userAgent: null, ip: null});
    // Copy the values out — the store mutates the row in place.
    const sessionId = store.sessions[0]!.id;
    const familyId = store.sessions[0]!.familyId;
    const previousHash = store.sessions[0]!.refreshTokenHash;

    const rotated = await rotateSession(service, {refreshToken: issued.refreshToken, userAgent: null, ip: null});

    expect(rotated.session.id).toBe(sessionId);
    expect(rotated.session.familyId).toBe(familyId);
    expect(store.sessions[0]!.refreshTokenHash).toBe(sha256Hex(rotated.refreshToken));
    expect(store.sessions[0]!.previousRefreshTokenHash).toBe(previousHash);
    expect(rotated.refreshToken).not.toBe(issued.refreshToken);
  });

  it('revokes the whole family when an old refresh token is replayed', async () => {
    const issued = await issueSession(service, {userId: 'user-1', email: null, userAgent: null, ip: null});
    await rotateSession(service, {refreshToken: issued.refreshToken, userAgent: null, ip: null});

    // Well outside the grace window — this is a replay, not a race.
    clock.now = new Date(clock.now.getTime() + 60_000);

    await expect(
      rotateSession(service, {refreshToken: issued.refreshToken, userAgent: null, ip: null}),
    ).rejects.toBeInstanceOf(AppError);

    expect(store.sessions[0]!.status).toBe('REVOKED');
    expect(store.sessions[0]!.revokedAt).not.toBeNull();
  });

  it('treats a double refresh inside the grace window as benign', async () => {
    const issued = await issueSession(service, {userId: 'user-1', email: null, userAgent: null, ip: null});
    await rotateSession(service, {refreshToken: issued.refreshToken, userAgent: null, ip: null});

    clock.now = new Date(clock.now.getTime() + 1_000);

    const rotated = await rotateSession(service, {refreshToken: issued.refreshToken, userAgent: null, ip: null});
    expect(rotated.accessToken).toBeTruthy();
    expect(store.sessions[0]!.status).toBe('ACTIVE');
  });

  it('rejects an unknown refresh token', async () => {
    await expect(
      rotateSession(service, {refreshToken: 'not-a-real-token', userAgent: null, ip: null}),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('rejects a missing refresh token', async () => {
    await expect(
      rotateSession(service, {refreshToken: null, userAgent: null, ip: null}),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('rejects an expired session', async () => {
    const issued = await issueSession(service, {userId: 'user-1', email: null, userAgent: null, ip: null});
    clock.now = new Date(clock.now.getTime() + 2_592_001_000);

    await expect(
      rotateSession(service, {refreshToken: issued.refreshToken, userAgent: null, ip: null}),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('refuses an access check on a revoked session', async () => {
    const issued = await issueSession(service, {userId: 'user-1', email: null, userAgent: null, ip: null});
    await revokeSession(service, issued.session.id);

    await expect(requireActiveSession(service, issued.session.id)).rejects.toBeInstanceOf(AppError);
  });
});
