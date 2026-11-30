import { createHash, randomBytes } from 'node:crypto';

/** 32 random bytes (256-bit, spec E39), base64url. Only the hash is ever stored. */
export function newTrackingToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashTrackingToken(token) };
}

export function hashTrackingToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** No 0, 1, I, L or O, so refs read cleanly over the phone. */
const REF_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** 'FK-4M8D'. Uniqueness is enforced by the database; callers retry on collision. */
export function newOrderRef(rand: (n: number) => Uint8Array = (n) => randomBytes(n)): string {
  const bytes = rand(4);
  let ref = 'FK-';
  for (const b of bytes) ref += REF_ALPHABET[b % REF_ALPHABET.length];
  return ref;
}
