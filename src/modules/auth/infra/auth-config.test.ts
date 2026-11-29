import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fakeAuthLog } from '../application/fakes.test-helpers';
import { readAuthConfig } from './auth-config';

const STORED = `scrypt:16384:8:1:${Buffer.from('salt-salt-salt!!').toString('base64url')}:${Buffer.alloc(32, 7).toString('base64url')}`;
const SECRET = 'x'.repeat(32);

describe('readAuthConfig (AC-03)', () => {
  it.each([
    ['missing stored value', { SESSION_SECRET: SECRET }, 'ADMIN_PASSWORD_HASH', 'missing'],
    [
      'empty stored value',
      { ADMIN_PASSWORD_HASH: '', SESSION_SECRET: SECRET },
      'ADMIN_PASSWORD_HASH',
      'missing',
    ],
    [
      'unreadable stored value',
      { ADMIN_PASSWORD_HASH: 'scrypt:abc', SESSION_SECRET: SECRET },
      'ADMIN_PASSWORD_HASH',
      'unreadable',
    ],
    ['missing secret', { ADMIN_PASSWORD_HASH: STORED }, 'SESSION_SECRET', 'missing'],
    [
      'secret of 31 characters',
      { ADMIN_PASSWORD_HASH: STORED, SESSION_SECRET: 'x'.repeat(31) },
      'SESSION_SECRET',
      'too_short',
    ],
  ])('is unavailable for %s, logged once by name and never by content', (_label, env, value, reason) => {
    const log = fakeAuthLog();
    expect(readAuthConfig(env, log)).toEqual({ status: 'unavailable' });
    expect(log.events).toEqual([{ name: 'auth.config.unavailable', fields: { value, reason } }]);
    const logged = JSON.stringify(log.events);
    expect(logged).not.toContain(SECRET.slice(0, 31));
    expect(logged).not.toContain('scrypt:');
  });

  it('is available with a keyring when both values are valid', () => {
    const log = fakeAuthLog();
    const config = readAuthConfig({ ADMIN_PASSWORD_HASH: STORED, SESSION_SECRET: SECRET }, log);
    expect(log.events).toEqual([]);
    if (config.status !== 'available') throw new Error('expected available');
    expect(config.storedPasswordValue.N).toBe(16384);

    const { keyring } = config;
    expect(keyring.passwordFingerprint).toHaveLength(43);
    expect(keyring.passwordFingerprint).toBe(createHmac('sha256', SECRET).update(STORED).digest('base64url'));
    const token = keyring.newToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(keyring.newToken()).not.toBe(token);
    expect(keyring.hmac(token)).toBe(createHmac('sha256', SECRET).update(token).digest('base64url'));
    expect(keyring.hmac(token)).toHaveLength(43);
  });

  it('gives a different fingerprint for a freshly produced value of the same password (AC-11)', () => {
    const other = STORED.replace(
      Buffer.from('salt-salt-salt!!').toString('base64url'),
      Buffer.from('other-salt-here!').toString('base64url'),
    );
    const a = readAuthConfig({ ADMIN_PASSWORD_HASH: STORED, SESSION_SECRET: SECRET }, fakeAuthLog());
    const b = readAuthConfig({ ADMIN_PASSWORD_HASH: other, SESSION_SECRET: SECRET }, fakeAuthLog());
    if (a.status !== 'available' || b.status !== 'available') throw new Error('expected available');
    expect(a.keyring.passwordFingerprint).not.toBe(b.keyring.passwordFingerprint);
  });
});
