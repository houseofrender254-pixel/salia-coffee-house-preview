import {createHmac, randomBytes, randomInt, timingSafeEqual} from 'node:crypto';

/**
 * The six-digit code, as an alternative to a password.
 *
 * The customer asks for a code, the API emails it, and they type it in. It
 * is a second way into the same account, not a second factor.
 *
 * A code is short — six digits is a million possibilities — so it is never
 * stored as it is. It is stored as an HMAC of the server's own secret, which
 * means a copy of the database cannot be turned back into usable codes, and
 * the lookup can still be by hash.
 */

export const CODE_LENGTH = 6;
export const SALT_LENGTH = 16;

/** A fresh code: six digits, drawn without modulo bias. */
export function generateCode(): string {
  return String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
}

/** A fresh salt, for the code's hash. */
export function generateSalt(): string {
  return randomBytes(SALT_LENGTH).toString('hex');
}

/**
 * The stored form of a code.
 *
 * The HMAC key is the server's own secret, so the hash cannot be computed
 * from the database alone.
 */
export function hashCode(code: string, salt: string, secret: string): string {
  return createHmac('sha256', secret).update(`${salt}:${code}`).digest('hex');
}

/** Compare two hashes in constant time. */
export function hashesMatch(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}
