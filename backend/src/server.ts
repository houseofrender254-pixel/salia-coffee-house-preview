import {createApp} from './app.js';
import {loadConfig, type Config} from './config.js';
import {createFirebaseVerifier} from './services/firebase.js';
import {createPrismaStore, createUnavailableStore} from './store/prisma.js';
import type {Store} from './store/store.js';

/**
 * Wire the real dependencies.
 *
 * Shared by the Node server (`src/index.ts`) and the Vercel serverless entry
 * (`api/index.ts`) so both behave identically.
 */
export function buildProductionApp(): ReturnType<typeof createApp> {
  const config: Config = loadConfig();

  const store: Store = config.databaseUrl
    ? createPrismaStore(config.databaseUrl)
    : createUnavailableStore('The database is not configured yet. Please contact SALIA.');

  return createApp({config, store, firebase: createFirebaseVerifier(config)});
}
