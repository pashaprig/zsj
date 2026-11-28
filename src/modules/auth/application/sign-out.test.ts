import { describe, expect, it } from 'vitest';
import { formatSessionCookieValue, sessionExpiry } from '../domain/session';
import { checkSession } from './check-session';
import { availableConfig, fakeAuthLog, fakeClock, fakeSessionStore } from './fakes.test-helpers';
import type { AuthConfigStatus } from './ports';
import { signOut } from './sign-out';

function setup(config: AuthConfigStatus = availableConfig()) {
  const clock = fakeClock();
  const sessions = fakeSessionStore();
  const deletes: string[] = [];
  const original = sessions.deleteByTokenHmac.bind(sessions);
  sessions.deleteByTokenHmac = async (h) => {
    deletes.push(h);
    await original(h);
  };
  const deps = { config, sessions, clock, log: fakeAuthLog() };
  const seed = (token: string) => {
    const now = clock.now();
    sessions.rows.set(`hmac(${token})`, {
      id: token,
      tokenHmac: `hmac(${token})`,
      passwordFingerprint: 'fp-current',
      signedInAt: now,
      expiresAt: sessionExpiry(now),
    });
    return formatSessionCookieValue(token, now);
  };
  return { deps, sessions, deletes, seed };
}

describe('signOut — flow 4 (AC-10)', () => {
  it('ends this session everywhere, including an earlier copy, and leaves other sessions valid', async () => {
    const { deps, seed } = setup();
    const a = seed('a');
    const copyOfA = `${a}`;
    const b = seed('b');
    await signOut(a, deps);
    expect(checkSession(a, deps).kind).toBe('none');
    expect(checkSession(copyOfA, deps).kind).toBe('none');
    expect(checkSession(b, deps).kind).toBe('valid');
  });

  it('is idempotent', async () => {
    const { deps, seed } = setup();
    const a = seed('a');
    await signOut(a, deps);
    await expect(signOut(a, deps)).resolves.toBeUndefined();
  });

  it('does nothing for no cookie or a garbage cookie', async () => {
    const { deps, deletes } = setup();
    await signOut(undefined, deps);
    await signOut('garbage', deps);
    expect(deletes).toEqual([]);
  });

  it('does nothing while the configuration is unavailable', async () => {
    const { deps, deletes } = setup({ status: 'unavailable' });
    await signOut(formatSessionCookieValue('a', new Date()), deps);
    expect(deletes).toEqual([]);
  });
});
