import {Hono} from 'hono';
import type {AppDeps, AppEnv} from '../deps.js';
import {AppError} from '../lib/errors.js';
import {requireAuth} from '../middleware/auth.js';
import {signRealtimeToken} from '../services/realtime-token.js';
import type {SessionServiceDeps} from '../services/session.service.js';

/**
 * The Realtime bridge.
 *
 * The browser cannot read the session cookie, and Supabase Realtime does not
 * know that cookie. So the API hands the browser a short-lived Supabase token
 * that says who the customer is, in the form the row-level-security policies
 * can check.
 *
 * The token is not a login and grants nothing on its own: the app's session
 * cookie still decides who the caller is, and the token is refused outright
 * when the project is not configured.
 */
export function createRealtimeRoutes(deps: AppDeps, sessions: SessionServiceDeps) {
  const app = new Hono<AppEnv>();
  const auth = requireAuth({store: deps.store, sessions});

  /** A short-lived token for Supabase Realtime. */
  app.post('/token', auth, async c => {
    const supabase = deps.config.supabase;
    if (!supabase) {
      throw new AppError('service_unavailable', 'Live updates are not available right now.');
    }

    const user = c.get('user');
    const token = await signRealtimeToken({
      userId: user.id,
      email: user.email,
      supabase,
    });

    return c.json({
      realtime: {
        token: token.token,
        url: token.url,
        expires_at: token.expiresAt.toISOString(),
      },
    });
  });

  /** What the browser needs before it can subscribe. */
  app.get('/config', auth, async c => {
    const supabase = deps.config.supabase;
    if (!supabase) {
      throw new AppError('service_unavailable', 'Live updates are not available right now.');
    }

    return c.json({
      realtime: {
        url: supabase.url,
        anon_key: supabase.anonKey,
        bucket: supabase.bucket,
      },
    });
  });

  return app;
}
