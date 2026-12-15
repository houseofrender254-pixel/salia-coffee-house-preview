import type {MiddlewareHandler} from 'hono';
import {AppError} from '../lib/errors.js';

export interface RateLimitOptions {
  /** Requests allowed per window, per client. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
  /** How to identify the client. */
  key?: (c: Parameters<MiddlewareHandler>[0]) => string;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * A small in-memory fixed-window limiter.
 *
 * This is per-instance, so it protects a single process rather than a fleet.
 * That is the right trade-off for a single-node deployment; behind a load
 * balancer, move the counters to Redis.
 */
export function rateLimit(options: RateLimitOptions): MiddlewareHandler {
  const buckets = new Map<string, Bucket>();
  const keyOf = options.key ?? ((c) => c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown');

  return async (c, next) => {
    const now = Date.now();
    const key = keyOf(c);
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, {count: 1, resetAt: now + options.windowMs});
    } else if (bucket.count >= options.limit) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      c.header('Retry-After', String(retryAfter));
      throw new AppError('rate_limited', 'Too many attempts. Please wait a moment and try again.');
    } else {
      bucket.count += 1;
    }

    // Keep the map from growing without bound.
    if (buckets.size > 10_000) {
      for (const [existing, value] of buckets) {
        if (value.resetAt <= now) buckets.delete(existing);
      }
    }

    await next();
  };
}
