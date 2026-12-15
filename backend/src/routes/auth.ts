import {Hono} from 'hono';
import {getCookie, setCookie} from 'hono/cookie';
import {z} from 'zod';
import type {AppDeps, AppEnv} from '../deps.js';
import {ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME, cookieAttributes} from '../lib/cookies.js';
import {AppError} from '../lib/errors.js';
import {verifyAccessToken} from '../lib/jwt.js';
import type {Mailer} from '../lib/mail.js';
import {validationDetails} from '../lib/profile.js';
import {requireAuth} from '../middleware/auth.js';
import {rateLimit} from '../middleware/rate-limit.js';
import {loyaltySummary} from '../services/loyalty.service.js';
import {redeemSignInCode, requestSignInCode} from '../services/code.service.js';
import {
  requestPasswordReset,
  resetPassword,
  signInWithPassword,
  signUpWithPassword,
} from '../services/password.service.js';
import {revokeSession, rotateSession, type IssuedSession, type SessionServiceDeps} from '../services/session.service.js';
import {createSignInLink, redeemSignInLink} from '../services/sign-in-link.service.js';
import {signInWithFirebaseToken} from '../services/user.service.js';
import {clientContext} from './client.js';
import {loyaltyDto, profileDto, sessionDto, userDto} from './dto.js';

const sessionBody = z.object({idToken: z.string().min(1, 'A sign-in token is required.')});
const emailLinkBody = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').max(254, 'That address is too long.'),
});
const redeemBody = z.object({token: z.string().min(1, 'A sign-in link is required.')});
const passwordBody = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').max(254, 'That address is too long.'),
  password: z.string().min(1, 'Enter your password.').max(128, 'That password is too long.'),
});
const resetBody = z.object({
  token: z.string().min(1, 'A reset link is required.'),
  password: z.string().min(1, 'Enter a new password.').max(128, 'That password is too long.'),
});
const codeBody = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').max(254, 'That address is too long.'),
  code: z.string().trim().min(1, 'Enter your code.').max(10, 'That code is not right.'),
});

export function createAuthRoutes(deps: AppDeps, sessions: SessionServiceDeps, mailer: Mailer | null) {
  const app = new Hono<AppEnv>();

  /** Which sign-in methods this deployment offers. */
  app.get('/providers', c => c.json(deps.config.providers));

  /** Create an account with a password. */
  app.post(
    '/password/sign-up',
    rateLimit({limit: 5, windowMs: 10 * 60_000}),
    async c => {
      const body = await readJson(c);
      const parsed = passwordBody.safeParse(body);
      if (!parsed.success) {
        throw new AppError('validation_failed', 'Please check the details you entered.', {
          details: validationDetails(parsed.error),
        });
      }

      const {user, session} = await signUpWithPassword(
        {store: deps.store, sessions, mailer},
        parsed.data,
        clientContext(c, deps.config.trustProxy),
      );

      const identities = await deps.store.listIdentities(user.id);
      setAuthCookies(c, deps, session);

      return c.json({
        user: userDto(user, identities),
        profile: profileDto(user),
        session: sessionDto(session),
      });
    },
  );

  /** Sign in with a password. */
  app.post(
    '/password/sign-in',
    rateLimit({limit: 10, windowMs: 10 * 60_000}),
    async c => {
      const body = await readJson(c);
      const parsed = passwordBody.safeParse(body);
      if (!parsed.success) {
        throw new AppError('validation_failed', 'Please check the details you entered.', {
          details: validationDetails(parsed.error),
        });
      }

      const {user, session} = await signInWithPassword(
        {store: deps.store, sessions, mailer},
        parsed.data,
        clientContext(c, deps.config.trustProxy),
      );

      const identities = await deps.store.listIdentities(user.id);
      setAuthCookies(c, deps, session);

      return c.json({
        user: userDto(user, identities),
        profile: profileDto(user),
        session: sessionDto(session),
      });
    },
  );

  /** Ask for a password reset link. */
  app.post(
    '/password/reset-request',
    rateLimit({limit: 5, windowMs: 10 * 60_000}),
    async c => {
      const body = await readJson(c);
      const parsed = emailLinkBody.safeParse(body);
      if (!parsed.success) {
        throw new AppError('validation_failed', 'Please check the details you entered.', {
          details: validationDetails(parsed.error),
        });
      }

      const context = clientContext(c, deps.config.trustProxy);
      await requestPasswordReset({store: deps.store, sessions, mailer}, {email: parsed.data.email, ip: context.ip});

      // The same answer either way, so this cannot be used to find out who
      // has an account.
      return c.json({ok: true}, 202);
    },
  );

  /** Set a new password with a reset link. */
  app.post(
    '/password/reset',
    rateLimit({limit: 10, windowMs: 10 * 60_000}),
    async c => {
      const body = await readJson(c);
      const parsed = resetBody.safeParse(body);
      if (!parsed.success) {
        throw new AppError('validation_failed', 'Please check the details you entered.', {
          details: validationDetails(parsed.error),
        });
      }

      const {user, session} = await resetPassword(
        {store: deps.store, sessions, mailer},
        parsed.data,
        clientContext(c, deps.config.trustProxy),
      );

      const identities = await deps.store.listIdentities(user.id);
      setAuthCookies(c, deps, session);

      return c.json({
        user: userDto(user, identities),
        profile: profileDto(user),
        session: sessionDto(session),
      });
    },
  );

  /** Ask for a sign-in code. */
  app.post(
    '/code/request',
    rateLimit({limit: 5, windowMs: 10 * 60_000}),
    async c => {
      const body = await readJson(c);
      const parsed = emailLinkBody.safeParse(body);
      if (!parsed.success) {
        throw new AppError('validation_failed', 'Please check the details you entered.', {
          details: validationDetails(parsed.error),
        });
      }

      await requestSignInCode({store: deps.store, sessions, mailer}, {email: parsed.data.email});

      return c.json({ok: true}, 202);
    },
  );

  /** Sign in with a code. */
  app.post(
    '/code/redeem',
    rateLimit({limit: 20, windowMs: 10 * 60_000}),
    async c => {
      const body = await readJson(c);
      const parsed = codeBody.safeParse(body);
      if (!parsed.success) {
        throw new AppError('validation_failed', 'Please check the details you entered.', {
          details: validationDetails(parsed.error),
        });
      }

      const {user, session} = await redeemSignInCode(
        {store: deps.store, sessions, mailer},
        parsed.data,
        clientContext(c, deps.config.trustProxy),
      );

      const identities = await deps.store.listIdentities(user.id);
      setAuthCookies(c, deps, session);

      return c.json({
        user: userDto(user, identities),
        profile: profileDto(user),
        session: sessionDto(session),
      });
    },
  );

  /**
   * Ask for a sign-in link.
   *
   * The answer is the same whether or not the address has an account, because
   * the account is created when the link is used.
   */
  app.post(
    '/email-link',
    rateLimit({limit: 5, windowMs: 10 * 60_000}),
    async c => {
      const body = await readJson(c);
      const parsed = emailLinkBody.safeParse(body);
      if (!parsed.success) {
        throw new AppError('validation_failed', 'Please check the details you entered.', {
          details: validationDetails(parsed.error),
        });
      }

      const context = clientContext(c, deps.config.trustProxy);
      await createSignInLink({store: deps.store, sessions, mailer}, {email: parsed.data.email, ip: context.ip});

      return c.json({ok: true}, 202);
    },
  );

  /** Redeem a sign-in link and start a session. */
  app.post(
    '/email-link/redeem',
    rateLimit({limit: 20, windowMs: 60_000}),
    async c => {
      const body = await readJson(c);
      const parsed = redeemBody.safeParse(body);
      if (!parsed.success) {
        throw new AppError('invalid_request', 'A sign-in link is required.');
      }

      const {user, session} = await redeemSignInLink(
        {store: deps.store, sessions, mailer},
        {token: parsed.data.token, ...clientContext(c, deps.config.trustProxy)},
      );

      const identities = await deps.store.listIdentities(user.id);
      setAuthCookies(c, deps, session);

      return c.json({
        user: userDto(user, identities),
        profile: profileDto(user),
        session: sessionDto(session),
      });
    },
  );

  /**
   * Exchange a Firebase ID token for a SALIA session.
   *
   * This is the only endpoint the browser needs to call directly: everything
   * after sign-in travels on the httpOnly session cookie.
   */
  app.post(
    '/session',
    rateLimit({limit: 20, windowMs: 60_000}),
    async c => {
      const body = await readJson(c);
      const parsed = sessionBody.safeParse(body);
      if (!parsed.success) {
        throw new AppError('invalid_request', 'A sign-in token is required.');
      }

      const decoded = await deps.firebase.verify(parsed.data.idToken);
      const {user, session} = await signInWithFirebaseToken(
        {store: deps.store, sessions},
        {token: decoded, ...clientContext(c, deps.config.trustProxy)},
      );

      const identities = await deps.store.listIdentities(user.id);
      setAuthCookies(c, deps, session);

      return c.json({
        user: userDto(user, identities),
        profile: profileDto(user),
        session: sessionDto(session),
      });
    },
  );

  /** Rotate the refresh token and mint a new access token. */
  app.post(
    '/refresh',
    rateLimit({limit: 60, windowMs: 60_000}),
    async c => {
      const session = await rotateSession(sessions, {
        refreshToken: getCookie(c, REFRESH_COOKIE_NAME),
        ...clientContext(c, deps.config.trustProxy),
      });

      const user = await deps.store.findUserById(session.session.userId);
      if (!user) {
        throw new AppError('unauthenticated', 'Your session has expired. Please sign in again.', {clearSession: true});
      }

      const identities = await deps.store.listIdentities(user.id);
      setAuthCookies(c, deps, session);

      return c.json({
        user: userDto(user, identities),
        profile: profileDto(user),
        session: sessionDto(session),
      });
    },
  );

  /** Revoke the current session and clear the cookies. Idempotent. */
  app.post('/logout', async c => {
    const token = getCookie(c, ACCESS_COOKIE_NAME);
    if (token) {
      try {
        const claims = await verifyAccessToken(token, {
          secret: deps.config.jwtSecret,
          issuer: deps.config.jwtIssuer,
          audience: deps.config.jwtAudience,
          ttlSeconds: deps.config.accessTokenTtl,
        });
        await revokeSession(sessions, claims.sid);
      } catch {
        // An expired or broken token still ends with a cleared cookie.
      }
    }
    clearCookies(c, deps);
    return c.body(null, 204);
  });

  /** The signed-in state of the current session. */
  app.get('/me', requireAuth({store: deps.store, sessions}), async c => {
    const user = c.get('user');
    const identities = await deps.store.listIdentities(user.id);
    const loyalty = await loyaltySummary(deps.store, user.id);
    return c.json({
      user: userDto(user, identities),
      profile: profileDto(user),
      loyalty: loyaltyDto(loyalty.account, loyalty.tier, loyalty.nextTier),
      providers: deps.config.providers,
    });
  });

  return app;
}

function setAuthCookies(c: Parameters<typeof setCookie>[0], deps: AppDeps, session: IssuedSession): void {
  const attributes = cookieAttributes(deps.config, '/');
  setCookie(c, ACCESS_COOKIE_NAME, session.accessToken, {...attributes, maxAge: deps.config.accessTokenTtl});
  setCookie(c, REFRESH_COOKIE_NAME, session.refreshToken, {...attributes, maxAge: deps.config.refreshTokenTtl});
}

function clearCookies(c: Parameters<typeof setCookie>[0], deps: AppDeps): void {
  const attributes = cookieAttributes(deps.config, '/');
  setCookie(c, ACCESS_COOKIE_NAME, '', {...attributes, maxAge: 0});
  setCookie(c, REFRESH_COOKIE_NAME, '', {...attributes, maxAge: 0});
}

async function readJson(c: Parameters<typeof setCookie>[0]): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    return null;
  }
}
