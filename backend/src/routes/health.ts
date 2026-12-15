import {Hono} from 'hono';
import type {AppDeps} from '../deps.js';

export function createHealthRoutes(deps: AppDeps) {
  const app = new Hono();

  app.get('/', async c => {
    // `null` means no database is configured at all — the service is still up,
    // it just cannot serve data. Only a configured-but-unreachable database is
    // a hard failure, so a load balancer stops sending traffic to it.
    const database = deps.config.databaseUrl ? await deps.store.ping() : null;
    const healthy = database !== false;
    return c.json(
      {
        status: healthy ? 'ok' : 'degraded',
        service: 'salia-api',
        version: '0.1.0',
        db: database === null ? 'not-configured' : database ? 'up' : 'down',
        firebase: deps.config.firebase ? 'configured' : 'not-configured',
        time: new Date().toISOString(),
      },
      healthy ? 200 : 503,
    );
  });

  return app;
}
