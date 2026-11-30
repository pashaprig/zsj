import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { PasswordHasher } from '../application/ports';
import type { StoredPasswordValue } from '../domain/stored-password-value';

/** sad.md §4 choice 4: N = 2^14, r = 8, p = 1 (16 MiB). */
export const SCRYPT_COST = { N: 16384, r: 8, p: 1 } as const;
const SALT_BYTES = 16;
const KEY_BYTES = 32;

type Cost = { N: number; r: number; p: number };
type Derive = (password: string, salt: Uint8Array, keyLength: number, cost: Cost) => Promise<Uint8Array>;

const scryptDerive: Derive = (password, salt, keyLength, cost) =>
  new Promise((resolve, reject) =>
    scrypt(password, salt, keyLength, { ...cost, maxmem: 256 * cost.N * cost.r + 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );

/**
 * scrypt PasswordHasher with at most one derivation running at a time, so a sign-in flood costs
 * about one core and leaves the rest to public pages (quality goal 2).
 */
export function createScryptHasher(options: { cost?: Cost; derive?: Derive } = {}): PasswordHasher {
  const cost = options.cost ?? SCRYPT_COST;
  const derive = options.derive ?? scryptDerive;
  let queue: Promise<unknown> = Promise.resolve();
  const oneAtATime = <T>(job: () => Promise<T>): Promise<T> => {
    const run = queue.then(job, job);
    queue = run.catch(() => undefined);
    return run;
  };

  return {
    hash: (normalized) =>
      oneAtATime(async (): Promise<StoredPasswordValue> => {
        const salt = new Uint8Array(randomBytes(SALT_BYTES));
        const hash = await derive(normalized, salt, KEY_BYTES, cost);
        return { ...cost, salt, hash: new Uint8Array(hash) };
      }),
    verify: (normalized, stored) =>
      oneAtATime(async () => {
        const { N, r, p } = stored;
        const candidate = await derive(normalized, stored.salt, stored.hash.length, { N, r, p });
        return candidate.length === stored.hash.length && timingSafeEqual(candidate, stored.hash);
      }),
  };
}
