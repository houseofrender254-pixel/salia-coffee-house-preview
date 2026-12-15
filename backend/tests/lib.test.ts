import {describe, expect, it} from 'vitest';
import {randomRefreshToken, sha256Hex, timingSafeEqualStr} from '../src/lib/tokens.js';
import {buildAccessClaims, signAccessToken, verifyAccessToken} from '../src/lib/jwt.js';
import {providerFromToken, providerUidFrom, normalizeEmail, isEmailVerified} from '../src/lib/provider.js';
import {profilePatchSchema, profilePatchToUserPatch, validationDetails} from '../src/lib/profile.js';
import {resolveIdentityAction} from '../src/lib/identity.js';
import {corsOriginFor, isAllowedOrigin, requestOrigin} from '../src/lib/origin.js';
import {AppError} from '../src/lib/errors.js';
import {testConfig} from './helpers/env.js';

const TOKEN_OPTIONS = {
  secret: 'test-secret-that-is-definitely-longer-than-32-characters',
  issuer: 'https://api.test.local',
  audience: 'salia-web',
  ttlSeconds: 900,
};

describe('tokens', () => {
  it('hashes with SHA-256 (known vector)', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('generates 43-character base64url refresh tokens that do not repeat', () => {
    const tokens = new Set<string>();
    for (let index = 0; index < 10_000; index += 1) {
      const token = randomRefreshToken();
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      tokens.add(token);
    }
    expect(tokens.size).toBe(10_000);
  });

  it('compares strings without leaking length differences early', () => {
    expect(timingSafeEqualStr('abc', 'abc')).toBe(true);
    expect(timingSafeEqualStr('abc', 'abd')).toBe(false);
    expect(timingSafeEqualStr('abc', 'abcd')).toBe(false);
  });
});

describe('access tokens', () => {
  it('round-trips the claims', async () => {
    const {token} = await signAccessToken(
      {userId: 'user-1', sessionId: 'session-1', familyId: 'family-1', email: 'ada@example.com'},
      TOKEN_OPTIONS,
    );
    const claims = await verifyAccessToken(token, TOKEN_OPTIONS);
    expect(claims).toMatchObject({
      sub: 'user-1',
      sid: 'session-1',
      fam: 'family-1',
      email: 'ada@example.com',
      typ: 'access',
      ver: 1,
    });
  });

  it('builds the expected claim set', () => {
    expect(
      buildAccessClaims({
        userId: 'u',
        sessionId: 's',
        familyId: 'f',
        email: null,
      }),
    ).toEqual({sub: 'u', sid: 's', fam: 'f', email: null, typ: 'access', ver: 1});
  });

  it('rejects an expired token', async () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const {token} = await signAccessToken(
      {userId: 'u', sessionId: 's', familyId: 'f', email: null},
      {...TOKEN_OPTIONS, now},
    );
    await expect(
      verifyAccessToken(token, {...TOKEN_OPTIONS, now: new Date(now.getTime() + 3_600_000)}),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('rejects a token signed with a different issuer or audience', async () => {
    const {token} = await signAccessToken(
      {userId: 'u', sessionId: 's', familyId: 'f', email: null},
      TOKEN_OPTIONS,
    );
    await expect(
      verifyAccessToken(token, {...TOKEN_OPTIONS, issuer: 'https://other.local'}),
    ).rejects.toBeInstanceOf(AppError);
    await expect(
      verifyAccessToken(token, {...TOKEN_OPTIONS, audience: 'someone-else'}),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('rejects alg confusion — the algorithm is pinned to HS256', async () => {
    const {SignJWT} = await import('jose');
    const forged = await new SignJWT({sub: 'u', sid: 's', fam: 'f', typ: 'access', ver: 1})
      .setProtectedHeader({alg: 'HS384', typ: 'JWT'})
      .setIssuer(TOKEN_OPTIONS.issuer)
      .setAudience(TOKEN_OPTIONS.audience)
      .setSubject('u')
      .sign(new TextEncoder().encode(TOKEN_OPTIONS.secret));

    await expect(verifyAccessToken(forged, TOKEN_OPTIONS)).rejects.toBeInstanceOf(AppError);
  });

  it('rejects a tampered payload', async () => {
    const {token} = await signAccessToken(
      {userId: 'u', sessionId: 's', familyId: 'f', email: null},
      TOKEN_OPTIONS,
    );
    const [header, payload, signature] = token.split('.');
    const tampered = `${header}.${payload!.replace(/^./, 'x')}.${signature}`;
    await expect(verifyAccessToken(tampered, TOKEN_OPTIONS)).rejects.toBeInstanceOf(AppError);
  });
});

describe('provider mapping', () => {
  const cases: [string, string][] = [
    ['google.com', 'GOOGLE'],
    ['apple.com', 'APPLE'],
    ['password', 'PASSWORD'],
    ['email', 'EMAIL_LINK'],
  ];

  for (const [raw, expected] of cases) {
    it(`maps ${raw} to ${expected}`, () => {
      expect(providerFromToken({uid: 'u', firebase: {sign_in_provider: raw}})).toBe(expected);
    });
  }

  it('rejects providers SALIA does not offer', () => {
    for (const raw of ['phone', 'anonymous', 'saml.my-sso', 'oidc.my-idp']) {
      expect(providerFromToken({uid: 'u', firebase: {sign_in_provider: raw}})).toBe('unsupported');
    }
  });

  it('falls back to the legacy top-level claim', () => {
    expect(providerFromToken({uid: 'u', sign_in_provider: 'apple.com'})).toBe('APPLE');
    expect(providerFromToken({uid: 'u'})).toBe('unsupported');
  });

  it('uses the provider subject, not the Firebase uid', () => {
    const token = {
      uid: 'firebase-uid',
      firebase: {identities: {'google.com': ['google-subject']}},
    };
    expect(providerUidFrom(token, 'GOOGLE')).toBe('google-subject');
  });

  it('falls back to the Firebase uid when the subject is missing', () => {
    expect(providerUidFrom({uid: 'firebase-uid'}, 'APPLE')).toBe('firebase-uid');
  });

  it('keys email providers by the lower-cased email', () => {
    expect(providerUidFrom({uid: 'u', email: 'Ada@Example.COM'}, 'PASSWORD')).toBe('ada@example.com');
  });

  it('reads email verification from the top-level claim', () => {
    expect(isEmailVerified({uid: 'u', email_verified: true})).toBe(true);
    expect(isEmailVerified({uid: 'u'})).toBe(false);
  });

  it('normalises emails', () => {
    expect(normalizeEmail('  Ada@Example.com ')).toBe('ada@example.com');
    expect(normalizeEmail('')).toBeNull();
    expect(normalizeEmail(undefined)).toBeNull();
  });
});

describe('profile validation', () => {
  it('requires a full name', () => {
    const parsed = profilePatchSchema.safeParse({full_name: '   '});
    expect(parsed.success).toBe(false);
  });

  it('enforces the length limits the frontend uses', () => {
    expect(profilePatchSchema.safeParse({full_name: 'a'.repeat(160)}).success).toBe(true);
    expect(profilePatchSchema.safeParse({full_name: 'a'.repeat(161)}).success).toBe(false);
    expect(profilePatchSchema.safeParse({full_name: 'Ada', company: 'a'.repeat(161)}).success).toBe(false);
    expect(profilePatchSchema.safeParse({full_name: 'Ada', country: 'a'.repeat(101)}).success).toBe(false);
    expect(profilePatchSchema.safeParse({full_name: 'Ada', phone: 'a'.repeat(51)}).success).toBe(false);
  });

  it('reports the offending field', () => {
    const parsed = profilePatchSchema.safeParse({full_name: '', phone: 'a'.repeat(51)});
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    const details = validationDetails(parsed.error);
    expect(details.map(detail => detail.path)).toContain('full_name');
    expect(details.map(detail => detail.path)).toContain('phone');
  });

  it('only touches the fields that were sent', () => {
    expect(profilePatchToUserPatch({company: ''})).toEqual({company: null});
    expect(profilePatchToUserPatch({full_name: 'Ada', phone: '+254'})).toEqual({
      fullName: 'Ada',
      phone: '+254',
    });
  });
});

describe('identity linking', () => {
  const base = {provider: 'GOOGLE' as const, emailNormalized: 'ada@example.com', emailVerified: true};

  it('uses an existing identity', () => {
    expect(
      resolveIdentityAction({
        ...base,
        lookup: {identity: {userId: 'u1'}, userByEmail: null, userByFirebaseUid: null},
      }),
    ).toEqual({kind: 'use-existing', userId: 'u1'});
  });

  it('links to an account with the same verified email', () => {
    expect(
      resolveIdentityAction({
        ...base,
        lookup: {identity: null, userByEmail: {id: 'u2'}, userByFirebaseUid: null},
      }),
    ).toEqual({kind: 'link', userId: 'u2'});
  });

  it('never links on an unverified email', () => {
    expect(
      resolveIdentityAction({
        ...base,
        emailVerified: false,
        lookup: {identity: null, userByEmail: {id: 'u2'}, userByFirebaseUid: null},
      }),
    ).toEqual({kind: 'create'});
  });

  it('creates an account for an unknown email', () => {
    expect(
      resolveIdentityAction({
        ...base,
        lookup: {identity: null, userByEmail: null, userByFirebaseUid: null},
      }),
    ).toEqual({kind: 'create'});
  });

  it('refuses an unsupported provider', () => {
    expect(
      resolveIdentityAction({
        ...base,
        provider: 'unsupported',
        lookup: {identity: null, userByEmail: {id: 'u2'}, userByFirebaseUid: null},
      }),
    ).toEqual({kind: 'unsupported'});
  });
});

describe('origin handling', () => {
  const allowed = ['https://site.example.com'];

  it('allows only exact origins', () => {
    expect(isAllowedOrigin('https://site.example.com', allowed)).toBe(true);
    expect(isAllowedOrigin('https://site.example.com/', allowed)).toBe(true);
    expect(isAllowedOrigin('https://evil.example.com', allowed)).toBe(false);
    expect(isAllowedOrigin('https://site.example.com.evil.test', allowed)).toBe(false);
    expect(isAllowedOrigin(undefined, allowed)).toBe(false);
  });

  it('never answers with a wildcard', () => {
    expect(corsOriginFor('https://site.example.com', allowed)).toBe('https://site.example.com');
    expect(corsOriginFor('https://evil.example.com', allowed)).toBeNull();
  });

  it('falls back to the referer origin', () => {
    const headers = new Headers({referer: 'https://site.example.com/account'});
    expect(requestOrigin(headers)).toBe('https://site.example.com');
  });
});

describe('configuration', () => {
  it('rejects a short JWT secret', () => {
    expect(() => testConfig({JWT_SECRET: 'too-short'})).toThrow(/JWT_SECRET/);
  });

  it('rejects SameSite=None without Secure', () => {
    expect(() => testConfig({COOKIE_SAMESITE: 'None', COOKIE_SECURE: 'false'})).toThrow(/COOKIE_SECURE/);
  });

  it('accepts SameSite=None with Secure', () => {
    expect(() => testConfig({COOKIE_SAMESITE: 'None', COOKIE_SECURE: 'true'})).not.toThrow();
  });

  it('treats an unset database as unconfigured rather than broken', () => {
    expect(testConfig().databaseUrl).toBeNull();
  });
});
