import {generateCode, generateSalt, hashCode, hashesMatch} from '../lib/code.js';
import {AppError} from '../lib/errors.js';
import type {Mailer} from '../lib/mail.js';
import {normalizeEmail} from '../lib/provider.js';
import type {Store} from '../store/store.js';
import type {AccountUser} from '../types.js';
import {resolveAccount, roleForEmail} from './account.service.js';
import {issueSession, type ClientContext, type IssuedSession, type SessionServiceDeps} from './session.service.js';

/**
 * Signing in with a code instead of a password.
 *
 * The customer asks for a code, the API emails six digits, and they type
 * them in. It is another way into the same account — not a second factor —
 * so it works for anyone with an account, staff included.
 *
 * The code is short, so it is never stored as it is: the row holds an HMAC
 * of the server's own secret, and the code is only good for a few minutes
 * and a few tries.
 */

export interface CodeServiceDeps {
  store: Store;
  sessions: SessionServiceDeps;
  mailer: Mailer | null;
}

export interface CodeResult {
  user: AccountUser;
  session: IssuedSession;
}

function now(deps: CodeServiceDeps): Date {
  return deps.sessions.now ? deps.sessions.now() : new Date();
}

/**
 * Ask for a code.
 *
 * The answer is the same whether or not the address has an account: a code
 * is only useful for an account that exists, but saying so would leak which
 * addresses have one.
 */
export async function requestSignInCode(deps: CodeServiceDeps, input: {email: string}): Promise<void> {
  if (!deps.mailer) {
    throw new AppError('service_unavailable', 'Email sign-in is not available yet. Please contact SALIA.');
  }

  const emailNormalized = normalizeEmail(input.email);
  if (!emailNormalized) throw new AppError('validation_failed', 'Enter a valid email address.');

  const user = await deps.store.findUserByEmail(emailNormalized);
  if (!user) return;

  const code = generateCode();
  const salt = generateSalt();
  const minutes = Math.max(1, Math.round(deps.sessions.config.code.ttlSeconds / 60));

  await deps.store.createSignInCode({
    emailNormalized,
    salt,
    codeHash: hashCode(code, salt, deps.sessions.config.jwtSecret),
    expiresAt: new Date(now(deps).getTime() + deps.sessions.config.code.ttlSeconds * 1000),
  });

  await deps.mailer.send({
    to: input.email.trim(),
    subject: 'Your SALIA sign-in code',
    text: [
      'Hello,',
      '',
      `Your SALIA sign-in code is ${code}.`,
      '',
      `Type it on the sign-in page instead of your password. It works once,`,
      `and it stops working in ${minutes} minutes.`,
      '',
      'If you did not ask for it, you can ignore this email — nothing happens',
      'until the code is used.',
      '',
      'SALIA Coffee House',
    ].join('\n'),
    html: `<p>Hello,</p>
<p>Your SALIA sign-in code is <strong style="font-size:20px;letter-spacing:3px">${code}</strong>.</p>
<p>Type it on the sign-in page instead of your password. It works once, and it stops working in ${minutes} minutes.</p>
<p>If you did not ask for it, you can ignore this email — nothing happens until the code is used.</p>
<p>SALIA Coffee House</p>`,
  });
}

/** Sign in with a code. */
export async function redeemSignInCode(
  deps: CodeServiceDeps,
  input: {email: string; code: string},
  context: ClientContext,
): Promise<CodeResult> {
  const emailNormalized = normalizeEmail(input.email);
  const at = now(deps);

  const invalid = new AppError('invalid_request', 'That code is not right, or it has expired.');

  if (!emailNormalized) throw invalid;

  const code = String(input.code ?? '').trim();
  if (!/^\d{6}$/.test(code)) throw invalid;

  const candidates = (await deps.store.findSignInCodes(emailNormalized)).filter(
    entry => !entry.usedAt && entry.expiresAt.getTime() > at.getTime() && entry.attempts < deps.sessions.config.code.maxAttempts,
  );

  let match = null;
  for (const candidate of candidates) {
    if (hashesMatch(hashCode(code, candidate.salt, deps.sessions.config.jwtSecret), candidate.codeHash)) {
      match = candidate;
      break;
    }
  }

  if (!match) {
    // Every code still on offer for this address counts the try, so a wrong
    // code cannot be guessed one attempt at a time.
    for (const candidate of candidates) {
      await deps.store.updateSignInCode(candidate.id, {attempts: candidate.attempts + 1});
    }
    throw invalid;
  }

  if (!(await deps.store.consumeSignInCode(match.id, at))) throw invalid;

  // The code arrived in the mailbox, so the address is proven.
  const user = await resolveAccount(
    deps.store,
    {
      email: input.email.trim(),
      emailNormalized,
      provider: 'EMAIL_LINK',
      emailVerified: true,
      role: roleForEmail(emailNormalized, deps.sessions.config.adminEmail),
    },
    at,
  );

  const session = await issueSession(deps.sessions, {
    userId: user.id,
    email: user.email,
    userAgent: context.userAgent,
    ip: context.ip,
  });

  return {user, session};
}
