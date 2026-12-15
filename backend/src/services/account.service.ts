import type {Store} from '../store/store.js';
import type {AccountUser, AuthProvider, UserRole} from '../types.js';

/**
 * The role an address carries.
 *
 * There is one admin, and it is the address the deployment names. Nobody
 * else can become one, and the database refuses a second admin row — so a
 * duplicate admin cannot be created even by hand.
 */
export function roleForEmail(emailNormalized: string, adminEmail: string | null): UserRole {
  return adminEmail && emailNormalized === adminEmail ? 'ADMIN' : 'CUSTOMER';
}

/**
 * Finding or creating the account behind an email address.
 *
 * Three sign-in methods end up here — a password, a link and a code — and
 * they all agree on one thing: the lower-cased address is the account key.
 *
 * The `emailVerified` flag follows the proof, not the method. A password
 * proves the account but not the mailbox, so a password sign-up leaves the
 * address unverified; a link or a code arrives in the mailbox, so it is
 * proof enough and the address becomes verified.
 */
export async function resolveAccount(
  store: Store,
  input: {
    email: string;
    emailNormalized: string;
    /** The identity the sign-in came through. */
    provider: AuthProvider;
    /** Whether this sign-in proved control of the mailbox. */
    emailVerified: boolean;
    /** The role the address carries. */
    role?: UserRole;
  },
  at: Date,
): Promise<AccountUser> {
  let user = await store.findUserByEmail(input.emailNormalized);
  const role = input.role ?? 'CUSTOMER';

  if (!user) {
    user = await store.createUser({
      email: input.email,
      emailNormalized: input.emailNormalized,
      emailVerified: input.emailVerified,
      displayName: null,
      avatarUrl: null,
      firebaseUid: null,
      role,
    });
  } else {
    user = await store.updateUser(user.id, {
      emailVerified: input.emailVerified || user.emailVerified,
      lastLoginAt: at,
      // The role follows the address, so it cannot drift.
      role,
    });
  }

  // One identity per (provider, subject). For an address-based provider the
  // subject is the lower-cased address.
  const identity = await store.findIdentity(input.provider, input.emailNormalized);
  if (identity) {
    await store.touchIdentity(identity.id, {emailVerified: input.emailVerified, lastLoginAt: at});
  } else {
    await store.createIdentity({
      userId: user.id,
      provider: input.provider,
      providerUid: input.emailNormalized,
      firebaseUid: null,
      email: input.email,
      emailVerified: input.emailVerified,
    });
  }

  return user;
}
