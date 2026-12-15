import type {AuthProvider} from '../types.js';

/**
 * The shape of a Firebase ID token we care about. Firebase's `DecodedIdToken`
 * satisfies this, but the functions below work on the plain object so they can
 * be unit-tested without the firebase-admin SDK.
 */
export interface FirebaseTokenLike {
  uid: string;
  email?: string | null;
  email_verified?: boolean;
  name?: string | null;
  picture?: string | null;
  sign_in_provider?: string | null;
  firebase?: {
    sign_in_provider?: string | null;
    identities?: Record<string, string[] | undefined> | null;
  } | null;
}

const PROVIDER_MAP: Record<string, AuthProvider> = {
  'google.com': 'GOOGLE',
  'apple.com': 'APPLE',
  password: 'PASSWORD',
  email: 'EMAIL_LINK',
};

/**
 * Map the Firebase sign-in provider onto SALIA's provider enum.
 *
 * `firebase.sign_in_provider` is the current location; the top-level
 * `sign_in_provider` is the legacy one and is used as a fallback.
 */
export function providerFromToken(token: FirebaseTokenLike): AuthProvider | 'unsupported' {
  const raw = token.firebase?.sign_in_provider ?? token.sign_in_provider ?? '';
  return PROVIDER_MAP[raw] ?? 'unsupported';
}

/**
 * The provider-native subject for an identity.
 *
 * For Google and Apple this is the provider's own `sub` (from
 * `firebase.identities`), which is stable even if Firebase re-links accounts.
 * For email-based providers the lower-cased email is the subject.
 */
export function providerUidFrom(token: FirebaseTokenLike, provider: AuthProvider): string {
  const identities = token.firebase?.identities ?? {};
  switch (provider) {
    case 'GOOGLE':
      return identities['google.com']?.[0] ?? token.uid;
    case 'APPLE':
      return identities['apple.com']?.[0] ?? token.uid;
    case 'PASSWORD':
    case 'EMAIL_LINK':
      return (token.email ?? '').trim().toLowerCase() || token.uid;
  }
}

export function isEmailVerified(token: FirebaseTokenLike): boolean {
  return token.email_verified === true;
}

export function normalizeEmail(email: string | null | undefined): string | null {
  const trimmed = (email ?? '').trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}
