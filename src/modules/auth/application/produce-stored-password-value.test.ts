import { describe, expect, it } from 'vitest';
import { parseStoredPasswordValue } from '../domain/stored-password-value';
import { fakeHashOf, fakePasswordHasher } from './fakes.test-helpers';
import { produceStoredPasswordValue } from './produce-stored-password-value';

describe('produceStoredPasswordValue (AC-12)', () => {
  it('produces a stored value in the shared format for an accepted password', async () => {
    const hasher = fakePasswordHasher();
    const result = await produceStoredPasswordValue('correct horse battery', hasher);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('unreachable');
    expect(result.value).toMatch(/^scrypt:16384:8:1:/);
    expect(parseStoredPasswordValue(result.value)).not.toBeNull();
  });

  it('hashes the NFC form of the password', async () => {
    const hasher = fakePasswordHasher();
    const result = await produceStoredPasswordValue('café au lait!', hasher);
    if (!result.ok) throw new Error('unreachable');
    const parsed = parseStoredPasswordValue(result.value)!;
    expect(Array.from(parsed.hash)).toEqual(Array.from(fakeHashOf('café au lait!'.normalize('NFC'))));
  });

  it('refuses a password shorter than 12 characters without hashing it', async () => {
    const hasher = fakePasswordHasher();
    expect(await produceStoredPasswordValue('short pass!', hasher)).toEqual({
      ok: false,
      reason: 'too_short',
      limit: 12,
    });
    expect(hasher.calls.hash).toBe(0);
  });

  it('refuses a password longer than 128 characters without hashing it', async () => {
    const hasher = fakePasswordHasher();
    expect(await produceStoredPasswordValue('a'.repeat(129), hasher)).toEqual({
      ok: false,
      reason: 'too_long',
      limit: 128,
    });
    expect(hasher.calls.hash).toBe(0);
  });
});
