import {AppError} from '../lib/errors.js';
import {resolveIdentityAction} from '../lib/identity.js';
import {
  isEmailVerified,
  normalizeEmail,
  providerFromToken,
  providerUidFrom,
  type FirebaseTokenLike,
} from '../lib/provider.js';
import type {Store} from '../store/store.js';
import type {AccountUser} from '../types.js';
import {issueSession, type ClientContext, type IssuedSession, type SessionServiceDeps} from './session.service.js';

export interface UserServiceDeps {
  store: Store;
  sessions: SessionServiceDeps;
}

export interface SignInResult {
  user: AccountUser;
  session: IssuedSession;
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as {code?: unknown}).code === 'P2002';
}

function now(deps: UserServiceDeps): Date {
  return deps.sessions.now ? deps.sessions.now() : new Date();
}

/**
 * Turn a verified Firebase ID token into a SALIA account plus a session.
 *
 * The provider decides which identity we look for; a verified email lets us
 * attach a Google or Apple identity to an account that was created with an
 * email and password.
 */
export async function signInWithFirebaseToken(
  deps: UserServiceDeps,
  input: {token: FirebaseTokenLike} & ClientContext,
): Promise<SignInResult> {
  const {store} = deps;
  const provider = providerFromToken(input.token);

  if (provider === 'unsupported') {
    throw new AppError('unsupported_provider', 'That sign-in method is not supported.');
  }

  const providerUid = providerUidFrom(input.token, provider);
  const emailNormalized = normalizeEmail(input.token.email);
  const emailVerified = isEmailVerified(input.token);

  const lookup = {
    identity: await store.findIdentity(provider, providerUid),
    userByEmail: emailNormalized ? await store.findUserByEmail(emailNormalized) : null,
    userByFirebaseUid: await store.findUserByFirebaseUid(input.token.uid),
  };

  const action = resolveIdentityAction({provider, emailNormalized, emailVerified, lookup});

  let user: AccountUser;

  switch (action.kind) {
    case 'unsupported':
      throw new AppError('unsupported_provider', 'That sign-in method is not supported.');

    case 'use-existing': {
      const existing = await store.findUserById(action.userId);
      if (!existing) {
        throw new AppError('unauthenticated', 'Your session is no longer valid. Please sign in again.');
      }
      user = await store.updateUser(existing.id, {
        lastLoginAt: now(deps),
        emailVerified: emailVerified || existing.emailVerified,
        displayName: existing.displayName ?? input.token.name ?? null,
        avatarUrl: existing.avatarUrl ?? input.token.picture ?? null,
      });
      break;
    }

    case 'link': {
      const existing = await store.findUserById(action.userId);
      if (!existing) {
        throw new AppError('unauthenticated', 'Your session is no longer valid. Please sign in again.');
      }
      try {
        await store.createIdentity({
          userId: existing.id,
          provider,
          providerUid,
          firebaseUid: input.token.uid,
          email: input.token.email ?? null,
          emailVerified,
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        // Another sign-in created the same identity first — carry on.
      }
      user = await store.updateUser(existing.id, {
        lastLoginAt: now(deps),
        emailVerified: emailVerified || existing.emailVerified,
        displayName: existing.displayName ?? input.token.name ?? null,
        avatarUrl: existing.avatarUrl ?? input.token.picture ?? null,
      });
      break;
    }

    case 'create': {
      try {
        user = await store.createUser({
          email: input.token.email ?? null,
          emailNormalized,
          emailVerified,
          displayName: input.token.name ?? null,
          avatarUrl: input.token.picture ?? null,
          firebaseUid: input.token.uid,
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        // Two tabs created the account at the same time — use the winner.
        const existing = emailNormalized ? await store.findUserByEmail(emailNormalized) : null;
        if (!existing) throw error;
        user = existing;
      }
      await store.createIdentity({
        userId: user.id,
        provider,
        providerUid,
        firebaseUid: input.token.uid,
        email: input.token.email ?? null,
        emailVerified,
      });
      await ensureLoyaltyAccount(store, user.id);
      break;
    }
  }

  if (user.status === 'BLOCKED') {
    throw new AppError('conflict', 'This account is not available. Please contact SALIA.');
  }

  const session = await issueSession(deps.sessions, {
    userId: user.id,
    email: user.email,
    userAgent: input.userAgent,
    ip: input.ip,
  });

  return {user, session};
}

/**
 * Every account gets a loyalty account on the entry tier, so the balance and
 * tier are always available to the account page.
 */
export async function ensureLoyaltyAccount(store: Store, userId: string): Promise<void> {
  const existing = await store.findLoyaltyAccount(userId);
  if (existing) return;
  const tier = await store.findLoyaltyTierByCode('member');
  try {
    await store.createLoyaltyAccount({userId, tierId: tier?.id ?? null});
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
  }
}
