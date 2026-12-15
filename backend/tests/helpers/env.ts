import {loadConfig, type Config} from '../../src/config.js';
import {AppError} from '../../src/lib/errors.js';
import type {FirebaseTokenLike} from '../../src/lib/provider.js';
import type {FirebaseVerifier} from '../../src/services/firebase.js';

const TEST_SECRET = 'test-secret-that-is-definitely-longer-than-32-characters';

export function testConfig(overrides: Record<string, string | undefined> = {}): Config {
  return loadConfig({
    NODE_ENV: 'test',
    JWT_SECRET: TEST_SECRET,
    JWT_ISSUER: 'https://api.test.local',
    JWT_AUDIENCE: 'salia-web',
    CORS_ORIGINS: 'https://site.example.com',
    // Assert the production cookie shape, not the local-dev one.
    COOKIE_SECURE: 'true',
    COOKIE_SAMESITE: 'Lax',
    ...overrides,
  });
}

/** A verifier that returns scripted tokens and rejects everything else. */
export function fakeFirebase(tokens: Record<string, FirebaseTokenLike>): FirebaseVerifier {
  return {
    async verify(idToken: string): Promise<FirebaseTokenLike> {
      const token = tokens[idToken];
      if (!token) {
        throw new AppError('invalid_token', 'Your sign-in has expired. Please sign in again.');
      }
      return token;
    },
  };
}

/** A Firebase token as the admin SDK would hand it over. */
export function googleToken(overrides: Partial<FirebaseTokenLike> = {}): FirebaseTokenLike {
  return {
    uid: 'firebase-uid-1',
    email: 'ada@example.com',
    email_verified: true,
    name: 'Ada Lovelace',
    picture: 'https://example.com/ada.png',
    sign_in_provider: 'google.com',
    firebase: {
      sign_in_provider: 'google.com',
      identities: {'google.com': ['google-subject-1']},
    },
    ...overrides,
  };
}
