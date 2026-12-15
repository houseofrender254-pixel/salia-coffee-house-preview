import {SignJWT} from 'jose';
import type {SupabaseConfig} from '../config.js';
import {AppError} from '../lib/errors.js';

/**
 * A short-lived Supabase token for the browser.
 *
 * The app's own session is an httpOnly cookie, so JavaScript cannot read it —
 * and Supabase Realtime does not know about that cookie. The bridge is this
 * token: the API signs it with the project's JWT secret, the browser hands it
 * to the Supabase client, and the row-level-security policies can then ask
 * who is listening.
 *
 * The claims carry the app's user id in `app_user_id`. The policies read it
 * back with `auth.jwt() ->> 'app_user_id'`, which is how a customer sees
 * their own rows and nobody else's.
 *
 * The token lives five minutes. It is not a login: it grants nothing on its
 * own, and the app's session cookie still decides who the caller is.
 */

export const REALTIME_TOKEN_TTL = 300;

export interface RealtimeTokenInput {
  userId: string;
  email: string | null;
  supabase: SupabaseConfig;
  ttlSeconds?: number;
  /** Injectable clock, so tests do not depend on wall time. */
  now?: Date;
}

export interface RealtimeToken {
  token: string;
  expiresAt: Date;
  /** The project URL the browser should connect to. */
  url: string;
}

export async function signRealtimeToken(input: RealtimeTokenInput): Promise<RealtimeToken> {
  if (!input.supabase.jwtSecret) {
    throw new AppError('service_unavailable', 'Live updates are not configured yet. Please contact SALIA.');
  }

  const now = input.now ?? new Date();
  const ttl = input.ttlSeconds ?? REALTIME_TOKEN_TTL;
  const expiresAt = new Date(now.getTime() + ttl * 1000);

  const token = await new SignJWT({
    role: 'authenticated',
    app_user_id: input.userId,
    email: input.email,
  })
    .setProtectedHeader({alg: 'HS256', typ: 'JWT'})
    .setIssuer(`${input.supabase.url}/auth/v1`)
    .setAudience('authenticated')
    .setSubject(input.userId)
    .setIssuedAt(Math.floor(now.getTime() / 1000))
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(new TextEncoder().encode(input.supabase.jwtSecret));

  return {token, expiresAt, url: input.supabase.url};
}
