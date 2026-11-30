import { describe, expect, it } from 'vitest';
import {
  formatStoredPasswordValue,
  parseStoredPasswordValue,
  type StoredPasswordValue,
} from './stored-password-value';

const value: StoredPasswordValue = {
  N: 16384,
  r: 8,
  p: 1,
  salt: Uint8Array.from([0, 1, 2, 250, 251, 252, 253, 254, 255, 62, 63, 64, 65, 66, 67, 68]),
  hash: Uint8Array.from(Array.from({ length: 32 }, (_, i) => (i * 37 + 5) % 256)),
};

describe('formatStoredPasswordValue', () => {
  it('writes scrypt:N:r:p:salt:hash with base64url without padding', () => {
    const text = formatStoredPasswordValue(value);
    expect(text).toMatch(/^scrypt:16384:8:1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/);
    expect(text).not.toContain('=');
    expect(text).not.toContain('$');
    expect(text.split(':')[4]).toBe(Buffer.from(value.salt).toString('base64url'));
  });
});

describe('parseStoredPasswordValue (AC-03 unreadable value)', () => {
  it('round-trips a formatted value', () => {
    const parsed = parseStoredPasswordValue(formatStoredPasswordValue(value));
    expect(parsed).not.toBeNull();
    expect(parsed!.N).toBe(16384);
    expect(parsed!.r).toBe(8);
    expect(parsed!.p).toBe(1);
    expect(Array.from(parsed!.salt)).toEqual(Array.from(value.salt));
    expect(Array.from(parsed!.hash)).toEqual(Array.from(value.hash));
  });

  it('round-trips other cost parameters', () => {
    const other = { ...value, N: 32768, r: 4, p: 2 };
    expect(parseStoredPasswordValue(formatStoredPasswordValue(other))).toMatchObject({
      N: 32768,
      r: 4,
      p: 2,
    });
  });

  const good = formatStoredPasswordValue(value);
  const [, n, r, p, salt, hash] = good.split(':');

  it.each([
    ['empty', ''],
    ['$-separated', `$scrypt$${n}$${r}$${p}$${salt}$${hash}`],
    ['$ inside', good.replace('scrypt:', 'scrypt:$')],
    ['wrong prefix', `bcrypt:${n}:${r}:${p}:${salt}:${hash}`],
    ['5 fields', `scrypt:${n}:${r}:${salt}:${hash}`],
    ['7 fields', `${good}:extra`],
    ['non-decimal N', `scrypt:0x4000:${r}:${p}:${salt}:${hash}`],
    ['non-decimal r', `scrypt:${n}:8a:${p}:${salt}:${hash}`],
    ['negative p', `scrypt:${n}:${r}:-1:${salt}:${hash}`],
    ['zero N', `scrypt:0:${r}:${p}:${salt}:${hash}`],
    ['empty salt', `scrypt:${n}:${r}:${p}::${hash}`],
    ['empty hash', `scrypt:${n}:${r}:${p}:${salt}:`],
    ['padding in salt', `scrypt:${n}:${r}:${p}:${salt}==:${hash}`],
    ['padding in hash', `scrypt:${n}:${r}:${p}:${salt}:${hash}=`],
    ['standard base64 chars', `scrypt:${n}:${r}:${p}:${salt}+/:${hash}`],
    ['surrounding whitespace', ` ${good} `],
    ['quoted', `"${good}"`],
    // Parses, but unusable or weak (review 2026-11-28 F4): sign-in must be unavailable, not a 500 or a 1/256 match.
    ['N not a power of 2', `scrypt:16383:${r}:${p}:${salt}:${hash}`],
    ['N below 2^14', `scrypt:8192:${r}:${p}:${salt}:${hash}`],
    ['N above 2^20', `scrypt:2097152:${r}:${p}:${salt}:${hash}`],
    ['r above 32', `scrypt:${n}:33:${p}:${salt}:${hash}`],
    ['p above 16', `scrypt:${n}:${r}:17:${salt}:${hash}`],
    ['salt shorter than 16 bytes', `scrypt:${n}:${r}:${p}:AAEC:${hash}`],
    ['1-byte hash', `scrypt:${n}:${r}:${p}:${salt}:AA`],
    ['hash longer than 32 bytes', `scrypt:${n}:${r}:${p}:${salt}:${hash}AAAA`],
  ])('returns null for %s', (_label, text) => {
    expect(parseStoredPasswordValue(text)).toBeNull();
  });
});
