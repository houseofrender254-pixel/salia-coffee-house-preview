import type {Config} from '../config.js';
import {AppError} from '../lib/errors.js';
import type {FirebaseTokenLike} from '../lib/provider.js';

export interface FirebaseVerifier {
  /** Verify a Firebase ID token, or throw an `invalid_token` AppError. */
  verify(idToken: string): Promise<FirebaseTokenLike>;
}

/**
 * Verifies Firebase ID tokens with firebase-admin.
 *
 * The SDK is imported lazily so the rest of the API (and the test suite) does
 * not pay for loading it, and so the service still boots without a Firebase
 * project configured.
 */
export function createFirebaseVerifier(config: Config): FirebaseVerifier {
  let authPromise: Promise<{verifyIdToken(token: string, checkRevoked?: boolean): Promise<unknown>}> | null = null;

  const auth = async () => {
    if (!config.firebase) {
      throw new AppError('service_unavailable', 'Account sign-in is not configured yet. Please contact SALIA.');
    }
    if (!authPromise) {
      authPromise = (async () => {
        const {cert, getApps, initializeApp} = await import('firebase-admin/app');
        const {getAuth} = await import('firebase-admin/auth');

        const existing = getApps();
        const app =
          existing[0] ??
          initializeApp({
            credential: cert({
              projectId: config.firebase!.projectId,
              clientEmail: config.firebase!.clientEmail,
              privateKey: config.firebase!.privateKey.replace(/\\n/g, '\n'),
            }),
            projectId: config.firebase!.projectId,
          });

        return getAuth(app) as unknown as {
          verifyIdToken(token: string, checkRevoked?: boolean): Promise<unknown>;
        };
      })();
    }
    return authPromise;
  };

  return {
    async verify(idToken: string): Promise<FirebaseTokenLike> {
      const client = await auth();
      try {
        const decoded = await client.verifyIdToken(idToken, config.firebaseCheckRevoked);
        return decoded as FirebaseTokenLike;
      } catch (cause) {
        throw new AppError('invalid_token', 'Your sign-in has expired. Please sign in again.', {cause});
      }
    },
  };
}
