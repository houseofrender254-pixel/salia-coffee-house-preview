import {AppError} from '../lib/errors.js';
import type {Mailer} from '../lib/mail.js';
import {normalizeEmail} from '../lib/provider.js';
import {randomRefreshToken, sha256Hex} from '../lib/tokens.js';
import type {Store} from '../store/store.js';
import type {AccountUser} from '../types.js';
import {resolveAccount, roleForEmail} from './account.service.js';
import {issueSession, type ClientContext, type IssuedSession, type SessionServiceDeps} from './session.service.js';

/**
 * Sign-in by email link.
 *
 * SALIA sends its own links, through Resend, rather than letting Firebase
 * send them: the mail comes from SALIA's own domain, the number of messages
 * is not tied to Firebase's quota, and the whole flow works on the free plan.
 *
 * The flow is:
 *
 *   1. The browser asks for a link. The API creates a random token, stores
 *      only its SHA-256 hash, and emails the raw token.
 *   2. The customer clicks the link. The browser posts the token back.
 *   3. The API finds the link, marks it used (once), and signs the customer
 *      in — creating the account if this is the first time.
 *
 * Because the customer proved they can read the mailbox, the address counts
 * as verified. That is what lets the link attach to an account that was
 * created earlier with Google or Apple.
 */

export interface SignInLinkDeps {
  store: Store;
  sessions: SessionServiceDeps;
  mailer: Mailer | null;
}

export interface CreatedSignInLink {
  /** The raw token — it is emailed and never stored. */
  token: string;
  /** The link the customer clicks. */
  url: string;
  expiresAt: Date;
}

export interface SignInLinkResult {
  user: AccountUser;
  session: IssuedSession;
}

const SUBJECT = 'Your SALIA sign-in link';

/** The text of the email, and the same message as HTML. */
function message(link: string, minutes: number): {text: string; html: string} {
  const text = [
    'Hello,',
    '',
    'Here is your link to sign in to your SALIA account:',
    '',
    link,
    '',
    `It works once, and it stops working in ${minutes} minutes.`,
    '',
    'If you did not ask for it, you can ignore this email — nothing happens',
    'until the link is used.',
    '',
    'SALIA Coffee House',
  ].join('\n');

  const html = `<p>Hello,</p>
<p>Here is your link to sign in to your SALIA account:</p>
<p><a href="${link}">Sign in to SALIA</a></p>
<p>It works once, and it stops working in ${minutes} minutes.</p>
<p>If you did not ask for it, you can ignore this email — nothing happens until the link is used.</p>
<p>SALIA Coffee House</p>`;

  return {text, html};
}

function now(deps: SignInLinkDeps): Date {
  return deps.sessions.now ? deps.sessions.now() : new Date();
}

/**
 * Create a link and email it.
 *
 * The address is always answered the same way — there is no account yet, and
 * the account is created when the link is used — so this cannot be used to
 * find out who has an account.
 */
export async function createSignInLink(
  deps: SignInLinkDeps,
  input: {email: string; ip: string | null},
): Promise<CreatedSignInLink> {
  if (!deps.mailer) {
    throw new AppError('service_unavailable', 'Email sign-in is not available yet. Please contact SALIA.');
  }

  const emailNormalized = normalizeEmail(input.email);
  if (!emailNormalized) {
    throw new AppError('validation_failed', 'Enter a valid email address.');
  }

  const token = randomRefreshToken();
  const expiresAt = new Date(now(deps).getTime() + deps.sessions.config.signInLink.ttlSeconds * 1000);

  await deps.store.createSignInLink({
    tokenHash: sha256Hex(token),
    email: input.email.trim(),
    emailNormalized,
    purpose: 'sign_in',
    userId: null,
    expiresAt,
    ip: input.ip,
  });

  // The token rides in the fragment: it is never sent to the web server, and
  // never appears in a referrer.
  const url = `${deps.sessions.config.signInLink.accountUrl}#sign_in_token=${encodeURIComponent(token)}`;

  const minutes = Math.max(1, Math.round(deps.sessions.config.signInLink.ttlSeconds / 60));
  const content = message(url, minutes);

  await deps.mailer.send({
    to: input.email.trim(),
    subject: SUBJECT,
    text: content.text,
    html: content.html,
  });

  return {token, url, expiresAt};
}

/**
 * Redeem a link: sign the customer in.
 *
 * The link is single-use. Two requests with the same token cannot both
 * succeed, because the row is claimed with a conditional update.
 */
export async function redeemSignInLink(
  deps: SignInLinkDeps,
  input: {token: string} & ClientContext,
): Promise<SignInLinkResult> {
  const invalid = new AppError('invalid_token', 'That sign-in link is invalid or has expired. Please request a new one.');

  const link = await deps.store.findSignInLink(sha256Hex(input.token));
  if (!link) throw invalid;
  if (link.purpose !== 'sign_in') throw invalid;
  if (link.usedAt) throw invalid;
  if (link.expiresAt.getTime() <= now(deps).getTime()) throw invalid;

  const at = now(deps);
  if (!(await deps.store.consumeSignInLink(link.id, at))) {
    // Somebody else claimed it between the lookup and the update.
    throw invalid;
  }

  // The link arrived in the mailbox, so the address is proven.
  const user = await resolveAccount(
    deps.store,
    {
      email: link.email,
      emailNormalized: link.emailNormalized,
      provider: 'EMAIL_LINK',
      emailVerified: true,
      role: roleForEmail(link.emailNormalized, deps.sessions.config.adminEmail),
    },
    at,
  );

  const session = await issueSession(deps.sessions, {
    userId: user.id,
    email: user.email,
    userAgent: input.userAgent,
    ip: input.ip,
  });

  return {user, session};
}
