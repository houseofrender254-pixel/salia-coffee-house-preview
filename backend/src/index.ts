import 'dotenv/config';
import {serve} from '@hono/node-server';
import {loadConfig} from './config.js';
import {createApp} from './app.js';
import {createFirebaseVerifier} from './services/firebase.js';
import {createPrismaStore, createUnavailableStore} from './store/prisma.js';

const config = loadConfig();

const store = config.databaseUrl
  ? createPrismaStore(config.databaseUrl)
  : createUnavailableStore('The database is not configured yet. Please contact SALIA.');

const app = createApp({config, store, firebase: createFirebaseVerifier(config)});

const server = serve({fetch: app.fetch, port: config.port}, info => {
  console.log(`[salia-api] listening on http://localhost:${info.port}`);
  if (!config.databaseUrl) console.warn('[salia-api] DATABASE_URL is not set — data routes will return 503.');
  if (!config.firebase) console.warn('[salia-api] Firebase is not configured — sign-in will return 503.');
});

const shutdown = () => {
  server.close(() => {
    void (store as { $disconnect?: () => Promise<void> }).$disconnect?.();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
