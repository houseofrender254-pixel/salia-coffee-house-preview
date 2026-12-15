import {Hono} from 'hono';
import type {AppDeps, AppEnv} from './deps.js';
import {corsMiddleware} from './middleware/cors.js';
import {csrfMiddleware} from './middleware/csrf.js';
import {createErrorHandler, notFoundHandler} from './middleware/error.js';
import {createResendMailer} from './lib/mail.js';
import {createAccountRoutes} from './routes/account.js';
import {createAuthRoutes} from './routes/auth.js';
import {createEnquiryRoutes} from './routes/enquiry.js';
import {createHealthRoutes} from './routes/health.js';
import {createRealtimeRoutes} from './routes/realtime.js';
import {createUploadRoutes} from './routes/uploads.js';
import type {SessionServiceDeps} from './services/session.service.js';

/**
 * Build the HTTP application.
 *
 * Everything the routes need arrives through `deps`, so the test suite can
 * build the same app against an in-memory store and a scripted Firebase
 * verifier.
 */
export function createApp(deps: AppDeps) {
  const sessions: SessionServiceDeps = {
    store: deps.store,
    config: deps.config,
    now: deps.now,
  };

  // The mailer comes from the configuration unless the caller supplies one.
  const mailer = deps.mailer ?? (deps.config.resend ? createResendMailer(deps.config.resend) : null);

  const app = new Hono<AppEnv>();

  app.onError(createErrorHandler(deps.config));
  app.notFound(notFoundHandler);

  app.use('*', corsMiddleware(deps.config.corsOrigins));
  app.use('/api/*', csrfMiddleware(deps.config.corsOrigins));

  app.route('/api/health', createHealthRoutes(deps));
  app.route('/api/auth', createAuthRoutes(deps, sessions, mailer));
  app.route('/api/account', createAccountRoutes(deps, sessions));
  app.route('/api/enquiries', createEnquiryRoutes(deps, sessions));
  app.route('/api/uploads', createUploadRoutes(deps, sessions));
  app.route('/api/realtime', createRealtimeRoutes(deps, sessions));

  return app;
}
