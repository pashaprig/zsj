import { describe, expect, it } from 'vitest';
import { formatStoredPasswordValue } from '../domain/stored-password-value';
import { createScryptHasher, SCRYPT_COST } from './scrypt-hasher';

const LOW = { N: 1024, r: 8, p: 1 };

describe('createScryptHasher', () => {
  it('uses N 16384, r 8, p 1 by default', () => {
    expect(SCRYPT_COST).toEqual({ N: 16384, r: 8, p: 1 });
  });

  it('hashes with a fresh 16-byte salt and a 32-byte key, and verifies the same password', async () => {
    const hasher = createScryptHasher({ cost: LOW });
    const a = await hasher.hash('correct horse battery');
    const b = await hasher.hash('correct horse battery');
    expect(a).toMatchObject(LOW);
    expect(a.salt).toHaveLength(16);
    expect(a.hash).toHaveLength(32);
    expect(formatStoredPasswordValue(a)).not.toBe(formatStoredPasswordValue(b));
    expect(await hasher.verify('correct horse battery', a)).toBe(true);
    expect(await hasher.verify('correct horse battery', b)).toBe(true);
  });

  it('returns false for a wrong password without throwing', async () => {
    const hasher = createScryptHasher({ cost: LOW });
    const v = await hasher.hash('correct horse battery');
    expect(await hasher.verify('wrong horse battery', v)).toBe(false);
  });

  it('verifies with the parameters stored in the value, not its own defaults', async () => {
    const low = await createScryptHasher({ cost: { N: 2048, r: 4, p: 1 } }).hash('correct horse battery');
    expect(await createScryptHasher({ cost: LOW }).verify('correct horse battery', low)).toBe(true);
  });

  it('runs one check at a time', async () => {
    let running = 0;
    let maxRunning = 0;
    const derive = async (password: string) => {
      running++;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((r) => setTimeout(r, 10));
      running--;
      return new TextEncoder().encode(password.padEnd(32, '.')).slice(0, 32);
    };
    const hasher = createScryptHasher({ cost: LOW, derive });
    const v = await hasher.hash('correct horse battery');
    const results = await Promise.all([hasher.verify('correct horse battery', v), hasher.verify('nope nope nope', v), hasher.hash('x'.repeat(12))]);
    expect(results.slice(0, 2)).toEqual([true, false]);
    expect(maxRunning).toBe(1);
  });

  it('keeps the queue going after a failed derivation', async () => {
    let calls = 0;
    const derive = async () => {
      if (++calls === 1) throw new Error('boom');
      return new Uint8Array(32);
    };
    const hasher = createScryptHasher({ cost: LOW, derive });
    await expect(hasher.hash('a'.repeat(12))).rejects.toThrow('boom');
    await expect(hasher.hash('a'.repeat(12))).resolves.toMatchObject(LOW);
  });
});
