import type {Context} from 'hono';
import type {ClientContext} from '../services/session.service.js';

/**
 * What we know about the caller.
 *
 * `X-Forwarded-For` is only trusted when the deployment says a proxy sets it.
 */
export function clientContext(c: Context, trustProxy: boolean): ClientContext {
  const forwarded = c.req.header('x-forwarded-for');
  const ip = trustProxy ? (forwarded?.split(',')[0]?.trim() || null) : (c.req.header('x-real-ip') ?? null);
  return {
    userAgent: c.req.header('user-agent') ?? null,
    ip,
  };
}
