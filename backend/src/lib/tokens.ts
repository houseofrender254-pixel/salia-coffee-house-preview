import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';

/**
 * Opaque refresh tokens.
 *
 * 32 bytes of CSPRNG output is 256 bits of entropy, so SHA-256 is the correct
 * way to store it at rest: there is no dictionary to brute-force, so a slow
 * KDF would only add latency. The raw token is never stored and never logged.
 */
export function randomRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

/** Constant-time comparison of two hex strings of equal length. */
export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}
