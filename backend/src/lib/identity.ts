import type {AuthProvider} from '../types.js';

/**
 * The decision the sign-in flow makes about a Firebase identity. Kept pure so
 * the account-linking rules can be tested without a database.
 */
export type IdentityAction =
  | {kind: 'use-existing'; userId: string}
  | {kind: 'link'; userId: string}
  | {kind: 'create'}
  | {kind: 'unsupported'};

export interface IdentityLookup {
  /** An AuthIdentity row already exists for this (provider, providerUid). */
  identity: {userId: string} | null;
  /** A user with the same (verified) email address. */
  userByEmail: {id: string} | null;
  /** A user whose primary Firebase UID matches. */
  userByFirebaseUid: {id: string} | null;
}

export interface ResolveIdentityInput {
  provider: AuthProvider | 'unsupported';
  emailNormalized: string | null;
  emailVerified: boolean;
  lookup: IdentityLookup;
}

/**
 * Decide how a verified Firebase token maps onto a SALIA account.
 *
 * The important rule: an identity is only *linked* to an existing account when
 * the provider asserts the email address is verified. Without that check, an
 * attacker could sign up with someone else's unverified address and take over
 * their account.
 */
export function resolveIdentityAction(input: ResolveIdentityInput): IdentityAction {
  if (input.lookup.identity) {
    return {kind: 'use-existing', userId: input.lookup.identity.userId};
  }
  if (input.provider === 'unsupported') {
    return {kind: 'unsupported'};
  }
  if (input.emailVerified && input.emailNormalized && input.lookup.userByEmail) {
    return {kind: 'link', userId: input.lookup.userByEmail.id};
  }
  if (input.lookup.userByFirebaseUid) {
    return {kind: 'use-existing', userId: input.lookup.userByFirebaseUid.id};
  }
  return {kind: 'create'};
}
