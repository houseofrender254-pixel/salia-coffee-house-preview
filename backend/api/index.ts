import {buildProductionApp} from '../src/server.js';

/**
 * Vercel serverless entry point.
 *
 * The same application runs as a long-lived Node server (`src/index.ts`) and
 * as a serverless function — the only difference is how it is invoked.
 */
export default buildProductionApp();
