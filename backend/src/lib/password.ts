import {randomBytes, scrypt as scryptCallback, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: {N: number; r: number; p: number; maxmem: number},
) => Promise<Buffer>;

/**
 * Passwords, held by SALIA itself.
 *
 * Firebase cannot hold them on this project, so the API does. The hash is
 * scrypt — deliberately slow, because the whole point of a password hash is
 * to be expensive to attack. The parameters are stored alongside the hash,
 * so they can be raised later without invalidating anyone's password.
 *
 * The format is:
 *
 *   scrypt$<N>$<r>$<p>$<salt base64>$<hash base64>
 */

const N = 16384;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

/** scrypt needs a generous memory allowance for the cost parameters above. */
const MAX_MEMORY = 64 * 1024 * 1024;

/** The shortest password SALIA accepts. The form asks for the same. */
export const PASSWORD_MIN_LENGTH = 12;

/** The longest password SALIA accepts. */
export const PASSWORD_MAX_LENGTH = 128;

/** Why a password is not acceptable, or null when it is. */
export function passwordProblem(password: string): string | null {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
    return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Use no more than ${PASSWORD_MAX_LENGTH} characters.`;
  }
  return null;
}

/** Hash a password. The result carries its own salt and parameters. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const hash = await scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, {N, r: R, p: P, maxmem: MAX_MEMORY});
  return ['scrypt', N, R, P, salt.toString('base64'), hash.toString('base64')].join('$');
}

/**
 * Check a password against a stored hash.
 *
 * The comparison is in constant time, so a wrong password cannot be found
 * one byte at a time.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = String(stored ?? '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  const [, nRaw, rRaw, pRaw, saltRaw, hashRaw] = parts;
  const cost = {N: Number(nRaw), r: Number(rRaw), p: Number(pRaw)};
  if (!Number.isInteger(cost.N) || !Number.isInteger(cost.r) || !Number.isInteger(cost.p)) return false;

  const salt = Buffer.from(saltRaw!, 'base64');
  const expected = Buffer.from(hashRaw!, 'base64');
  if (expected.length === 0) return false;

  const actual = await scrypt(password.normalize('NFKC'), salt, expected.length, {
    N: cost.N,
    r: cost.r,
    p: cost.p,
    maxmem: MAX_MEMORY,
  });

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
