import {AppError} from '../lib/errors.js';
import type {Mailer} from '../lib/mail.js';
import {passwordProblem, hashPassword, verifyPassword} from '../lib/password.js';
import {normalizeEmail} from '../lib/provider.js';
import {randomRefreshToken, sha256Hex} from '../lib/tokens.js';
import type {Store} from '../store/store.js';
import type {AccountUser} from '../types.js';
import {resolveAccount, roleForEmail} from './account.service.js';
import {issueSession, type ClientContext, type IssuedSession, type SessionServiceDeps} from './session.service.js';

/**
 * Passwords, and the reset that goes with them.
 *
 * The password is hashed with scrypt and kept in `password_credentials`. The
 * hash is the only thing in the row that matters; everything else is there
 * to slow down a guesser.
 */

export interface PasswordServiceDeps {
  store: Store;
  sessions: SessionServiceDeps;
  mailer: Mailer | null;
}

export interface PasswordResult {
  user: AccountUser;
  session: IssuedSession;
}

function now(deps: PasswordServiceDeps): Date {
  return deps.sessions.now ? deps.sessions.now() : new Date();
}

/** The message used whenever the account or the password is wrong. */
const WRONG_CREDENTIALS = 'That email and password do not match.';

function validatePassword(password: string): void {
  const problem = passwordProblem(password);
  if (problem) throw new AppError('validation_failed', problem);
}

/** Create an account with a password. */
export async function signUpWithPassword(
  deps: PasswordServiceDeps,
  input: {email: string; password: string},
  context: ClientContext,
): Promise<PasswordResult> {
  validatePassword(input.password);

  const emailNormalized = normalizeEmail(input.email);
  if (!emailNormalized) throw new AppError('validation_failed', 'Enter a valid email address.');

  const existing = await deps.store.findUserByEmail(emailNormalized);
  if (existing) {
    throw new AppError('conflict', 'There is already an account with that address. Sign in, or reset your password.');
  }

  const at = now(deps);

  // A password proves the account, not the mailbox, so the address stays
  // unverified until a link or a code proves it.
  const user = await resolveAccount(
    deps.store,
    {
      email: input.email.trim(),
      emailNormalized,
      provider: 'PASSWORD',
      emailVerified: false,
      role: roleForEmail(emailNormalized, deps.sessions.config.adminEmail),
    },
    at,
  );

  await deps.store.setPasswordCredential({
    userId: user.id,
    passwordHash: await hashPassword(input.password),
  });

  const session = await issueSession(deps.sessions, {
    userId: user.id,
    email: user.email,
    userAgent: context.userAgent,
    ip: context.ip,
  });

  return {user, session};
}

/** Sign in with a password. */
export async function signInWithPassword(
  deps: PasswordServiceDeps,
  input: {email: string; password: string},
  context: ClientContext,
): Promise<PasswordResult> {
  const emailNormalized = normalizeEmail(input.email);
  const at = now(deps);

  const user = emailNormalized ? await deps.store.findUserByEmail(emailNormalized) : null;
  const credential = user ? await deps.store.findPasswordCredential(user.id) : null;

  // The same message either way, so this cannot be used to find out who has
  // an account.
  const wrong = new AppError('invalid_request', WRONG_CREDENTIALS);

  if (!user || !credential) throw wrong;

  if (credential.lockedUntil && credential.lockedUntil.getTime() > at.getTime()) {
    const minutes = Math.max(1, Math.ceil((credential.lockedUntil.getTime() - at.getTime()) / 60000));
    throw new AppError('rate_limited', `Too many attempts. Please try again in ${minutes} minute(s).`);
  }

  if (!(await verifyPassword(input.password ?? '', credential.passwordHash))) {
    const attempts = credential.failedAttempts + 1;
    const patch: {failedAttempts: number; lockedUntil?: Date} = {failedAttempts: attempts};

    if (attempts >= deps.sessions.config.password.maxAttempts) {
      patch.lockedUntil = new Date(at.getTime() + deps.sessions.config.password.lockMinutes * 60_000);
    }

    await deps.store.updatePasswordCredential(user.id, patch);
    throw wrong;
  }

  await deps.store.updatePasswordCredential(user.id, {failedAttempts: 0, lockedUntil: null});

  const updated = await deps.store.updateUser(user.id, {lastLoginAt: at});

  const session = await issueSession(deps.sessions, {
    userId: updated.id,
    email: updated.email,
    userAgent: context.userAgent,
    ip: context.ip,
  });

  return {user: updated, session};
}

/**
 * Ask for a password reset.
 *
 * The answer is the same whether or not the address has an account, so this
 * cannot be used to find out who has one.
 */
export async function requestPasswordReset(
  deps: PasswordServiceDeps,
  input: {email: string; ip: string | null},
): Promise<void> {
  if (!deps.mailer) {
    throw new AppError('service_unavailable', 'Email sign-in is not available yet. Please contact SALIA.');
  }

  const emailNormalized = normalizeEmail(input.email);
  if (!emailNormalized) throw new AppError('validation_failed', 'Enter a valid email address.');

  const user = await deps.store.findUserByEmail(emailNormalized);
  if (!user) return;

  const token = randomRefreshToken();
  const minutes = Math.max(1, Math.round(deps.sessions.config.signInLink.ttlSeconds / 60));

  await deps.store.createSignInLink({
    tokenHash: sha256Hex(token),
    email: input.email.trim(),
    emailNormalized,
    purpose: 'password_reset',
    userId: user.id,
    expiresAt: new Date(now(deps).getTime() + deps.sessions.config.signInLink.ttlSeconds * 1000),
    ip: input.ip,
  });

  const url = `${deps.sessions.config.signInLink.accountUrl}#reset_password=${encodeURIComponent(token)}`;

  await deps.mailer.send({
    to: input.email.trim(),
    subject: 'Reset your SALIA password',
    text: [
      'Hello,',
      '',
      'Somebody asked to reset the password on your SALIA account. Open this link',
      'to choose a new one:',
      '',
      url,
      '',
      `It works once, and it stops working in ${minutes} minutes.`,
      '',
      'If that was not you, you can ignore this email — your password has not',
      'changed, and nobody has been let in.',
      '',
      'SALIA Coffee House',
    ].join('\n'),
    html: `<p>Hello,</p>
<p>Somebody asked to reset the password on your SALIA account. Open this link to choose a new one:</p>
<p><a href="${url}">Choose a new password</a></p>
<p>It works once, and it stops working in ${minutes} minutes.</p>
<p>If that was not you, you can ignore this email — your password has not changed, and nobody has been let in.</p>
<p>SALIA Coffee House</p>`,
  });
}

/** Set a new password with a reset link, and sign the customer in. */
export async function resetPassword(
  deps: PasswordServiceDeps,
  input: {token: string; password: string},
  context: ClientContext,
): Promise<PasswordResult> {
  validatePassword(input.password);

  const invalid = new AppError('invalid_token', 'That reset link is invalid or has expired. Please request a new one.');
  const at = now(deps);

  const link = await deps.store.findSignInLink(sha256Hex(input.token));
  if (!link || link.purpose !== 'password_reset') throw invalid;
  if (link.usedAt) throw invalid;
  if (link.expiresAt.getTime() <= at.getTime()) throw invalid;

  const user = link.userId ? await deps.store.findUserById(link.userId) : null;
  if (!user) throw invalid;

  if (!(await deps.store.consumeSignInLink(link.id, at))) throw invalid;

  await deps.store.setPasswordCredential({
    userId: user.id,
    passwordHash: await hashPassword(input.password),
  });

  // The old password is gone; any session opened with it is not good any more.
  await deps.store.revokeUserSessions(user.id, at);

  const updated = await deps.store.updateUser(user.id, {lastLoginAt: at, emailVerified: true});

  const session = await issueSession(deps.sessions, {
    userId: updated.id,
    email: updated.email,
    userAgent: context.userAgent,
    ip: context.ip,
  });

  return {user: updated, session};
}
