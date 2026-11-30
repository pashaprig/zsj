import { describe, expect, it } from 'vitest';
import { UNKNOWN_ADDRESS_KEY } from '../domain/address-key';
import { SESSION_TTL_MS } from '../domain/session';
import {
  availableConfig,
  fakeAttemptStore,
  fakeAuthLog,
  fakeClock,
  fakePasswordHasher,
  fakeSessionStore,
} from './fakes.test-helpers';
import type { AuthConfigStatus } from './ports';
import { signIn } from './sign-in';

const PASSWORD = 'correct horse battery';
const ADDR = '203.0.113.5';
const MIN = 60_000;

function setup(config: AuthConfigStatus = availableConfig(PASSWORD)) {
  const deps = {
    config,
    sessions: fakeSessionStore(),
    hasher: fakePasswordHasher(),
    attempts: fakeAttemptStore(),
    clock: fakeClock(),
    log: fakeAuthLog(),
  };
  const attempt = (password: string, ...rest: [rawAddress?: string | undefined, next?: string]) =>
    signIn({ password, rawAddress: rest.length === 0 ? ADDR : rest[0], next: rest[1] }, deps);
  return { deps, attempt };
}

describe('signIn — flow 1', () => {
  it('signs in with the correct password: session record, cookie value, safe return target (AC-01)', async () => {
    const { deps, attempt } = setup();
    const result = await attempt(PASSWORD, ADDR, '/admin/issues/new');
    expect(result).toMatchObject({ kind: 'ok', returnTo: '/admin/issues/new' });
    if (result.kind !== 'ok') throw new Error('unreachable');
    const now = deps.clock.now();
    expect(result.cookieValue).toBe(`t1.${now.getTime()}`);
    expect(result.expiresAt.getTime()).toBe(now.getTime() + SESSION_TTL_MS);
    const row = deps.sessions.rows.get('hmac(t1)');
    expect(row).toMatchObject({
      passwordFingerprint: 'fp-current',
      signedInAt: now,
      expiresAt: result.expiresAt,
    });
    expect(row!.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(deps.sessions.deleteExpiredCalls).toEqual([now]);
  });

  it('sends any other destination to /admin (AC-01)', async () => {
    const { attempt } = setup();
    expect(await attempt(PASSWORD, ADDR, 'https://evil.example/admin')).toMatchObject({
      kind: 'ok',
      returnTo: '/admin',
    });
    expect(await attempt(PASSWORD, ADDR, '/ru/archive')).toMatchObject({ kind: 'ok', returnTo: '/admin' });
    expect(await attempt(PASSWORD, ADDR)).toMatchObject({ kind: 'ok', returnTo: '/admin' });
  });

  it('NFC-normalizes the typed password before checking it', async () => {
    const { attempt } = setup(availableConfig('café au lait!'));
    expect(await attempt('café au lait!')).toMatchObject({ kind: 'ok' });
  });

  it('refuses a wrong password and opens nothing (AC-02)', async () => {
    const { deps, attempt } = setup();
    expect(await attempt('wrong password!!')).toEqual({ kind: 'wrong', pauseStarted: false });
    expect(deps.sessions.rows.size).toBe(0);
    expect(deps.log.events).toContainEqual({
      name: 'auth.sign_in.refused',
      fields: { addressKey: ADDR, reason: 'wrong' },
    });
  });

  it('treats an empty password as «empty», not an attempt — even while paused (AC-02, AC-07)', async () => {
    const { deps, attempt } = setup();
    expect(await attempt('')).toEqual({ kind: 'empty' });
    expect(deps.hasher.calls.verify).toBe(0);
    expect(deps.attempts.states.size).toBe(0);
    for (let i = 0; i < 5; i++) await attempt('wrong password!!');
    const pausedState = deps.attempts.get(ADDR);
    expect(await attempt('')).toEqual({ kind: 'empty' });
    expect(deps.attempts.get(ADDR)).toEqual(pausedState);
  });

  it('pauses the address at the 5th wrong attempt and logs it (AC-07)', async () => {
    const { deps, attempt } = setup();
    for (let i = 0; i < 4; i++)
      expect(await attempt('wrong password!!')).toEqual({ kind: 'wrong', pauseStarted: false });
    expect(await attempt('wrong password!!')).toEqual({ kind: 'wrong', pauseStarted: true });
    const started = deps.log.events.find((e) => e.name === 'auth.pause.started');
    expect(started?.fields).toEqual({
      addressKey: ADDR,
      until: new Date(deps.clock.now().getTime() + 15 * MIN).toISOString(),
    });
  });

  it('refuses the 6th attempt — even with the correct password — without checking it or extending the pause (AC-07)', async () => {
    const { deps, attempt } = setup();
    for (let i = 0; i < 5; i++) await attempt('wrong password!!');
    const verifies = deps.hasher.calls.verify;
    const state = deps.attempts.get(ADDR);
    deps.clock.advance(MIN + 1);
    expect(await attempt(PASSWORD)).toEqual({ kind: 'paused', minutesLeft: 14 });
    expect(deps.hasher.calls.verify).toBe(verifies);
    expect(deps.attempts.get(ADDR)).toEqual(state);
    expect(deps.sessions.rows.size).toBe(0);
    expect(deps.log.events).toContainEqual({
      name: 'auth.sign_in.refused',
      fields: { addressKey: ADDR, reason: 'paused' },
    });
  });

  it('does not pause other addresses (AC-07)', async () => {
    const { attempt } = setup();
    for (let i = 0; i < 5; i++) await attempt('wrong password!!');
    expect(await attempt(PASSWORD, '203.0.113.6')).toMatchObject({ kind: 'ok' });
  });

  it('lets the address try again after 15 minutes (AC-07)', async () => {
    const { deps, attempt } = setup();
    for (let i = 0; i < 5; i++) await attempt('wrong password!!');
    deps.clock.advance(15 * MIN);
    expect(await attempt(PASSWORD)).toMatchObject({ kind: 'ok' });
  });

  it('clears the address count on a successful sign-in (AC-07)', async () => {
    const { deps, attempt } = setup();
    for (let i = 0; i < 3; i++) await attempt('wrong password!!');
    expect(await attempt(PASSWORD)).toMatchObject({ kind: 'ok' });
    expect(deps.attempts.get(ADDR)).toBeUndefined();
    for (let i = 0; i < 4; i++)
      expect(await attempt('wrong password!!')).toEqual({ kind: 'wrong', pauseStarted: false });
  });

  it('counts a missing client address under the shared unknown key and warns', async () => {
    const { deps, attempt } = setup();
    await attempt('wrong password!!', undefined);
    expect(deps.attempts.get(UNKNOWN_ADDRESS_KEY)?.wrongAt).toHaveLength(1);
    expect(deps.log.names()).toContain('auth.client_address.missing');
  });

  it('lets nobody in while the configuration is unavailable, without checking or counting (AC-03)', async () => {
    const { deps, attempt } = setup({ status: 'unavailable' });
    expect(await attempt(PASSWORD)).toEqual({ kind: 'unavailable' });
    expect(await attempt('')).toEqual({ kind: 'unavailable' });
    expect(deps.hasher.calls.verify).toBe(0);
    expect(deps.attempts.states.size).toBe(0);
    expect(deps.sessions.rows.size).toBe(0);
  });

  it('logs the attempt duration and never the password, token or cookie value', async () => {
    const { deps, attempt } = setup();
    await attempt('wrong password!!');
    const ok = await attempt(PASSWORD);
    expect(deps.log.names()).toContain('auth.sign_in.timing');
    const logged = JSON.stringify(deps.log.events);
    expect(logged).not.toContain(PASSWORD);
    expect(logged).not.toContain('wrong password!!');
    expect(logged).not.toContain('t1');
    if (ok.kind === 'ok') expect(logged).not.toContain(ok.cookieValue);
  });
});

describe('signIn — concurrent attempts from one address (AC-07, review 2026-11-28 F1)', () => {
  it('lets at most 5 parallel wrong attempts reach the password check and pauses after them', async () => {
    const { deps, attempt } = setup();
    const gates: Array<() => void> = [];
    const verify = deps.hasher.verify;
    deps.hasher.verify = async (...args) => {
      await new Promise<void>((resolve) => gates.push(resolve));
      return verify(...args);
    };

    const pending = Array.from({ length: 10 }, () => attempt('wrong password!!'));
    await new Promise((r) => setTimeout(r, 0));
    expect(gates.length).toBeLessThanOrEqual(5);
    for (const open of gates) open();
    const results = await Promise.all(pending);

    expect(deps.hasher.calls.verify).toBe(5);
    expect(results.filter((r) => r.kind === 'wrong')).toHaveLength(5);
    expect(results.filter((r) => r.kind === 'paused')).toHaveLength(5);
    expect(results.filter((r) => r.kind === 'wrong' && r.pauseStarted)).toHaveLength(1);
    expect(deps.attempts.get(ADDR)?.pausedUntil).toBeDefined();
  });

  it('records each finished wrong attempt on the state as it is then, not on the copy read before the check', async () => {
    const { deps, attempt } = setup();
    const gates: Array<() => void> = [];
    const verify = deps.hasher.verify;
    deps.hasher.verify = async (...args) => {
      await new Promise<void>((resolve) => gates.push(resolve));
      return verify(...args);
    };
    const pending = [attempt('wrong password!!'), attempt('wrong password!!'), attempt('wrong password!!')];
    await new Promise((r) => setTimeout(r, 0));
    for (const open of gates) open();
    await Promise.all(pending);
    expect(deps.attempts.get(ADDR)?.wrongAt).toHaveLength(3);
  });

  it('gives back the reserved slot when the password check itself fails (review 2026-11-29 R1)', async () => {
    const { deps, attempt } = setup();
    const verify = deps.hasher.verify;
    deps.hasher.verify = async () => {
      throw new Error('scrypt out of memory');
    };
    for (let i = 0; i < 5; i += 1) {
      await expect(attempt('wrong password!!')).rejects.toThrow('scrypt out of memory');
    }

    deps.hasher.verify = verify;
    const sixth = await attempt('wrong password!!');
    expect(sixth).toEqual({ kind: 'wrong', pauseStarted: false });
    expect(deps.attempts.get(ADDR)?.wrongAt).toHaveLength(1);
  });
});

describe('signIn — database failures (AC-01, AC-03, review 2026-11-28 F8)', () => {
  it('keeps the sign-in when the housekeeping delete of expired sessions fails, and logs it', async () => {
    const { deps, attempt } = setup();
    deps.sessions.deleteExpired = async () => {
      throw new Error('db hiccup');
    };
    const result = await attempt(PASSWORD);
    expect(result).toMatchObject({ kind: 'ok' });
    expect(deps.sessions.rows.size).toBe(1);
    expect(deps.log.names()).toContain('auth.session_cleanup.failed');
  });

  it('answers «unavailable» when the session cannot be stored, and logs it', async () => {
    const { deps, attempt } = setup();
    deps.sessions.insert = async () => {
      throw new Error('db down');
    };
    expect(await attempt(PASSWORD)).toEqual({ kind: 'unavailable' });
    expect(deps.log.names()).toContain('auth.session_store.failed');
  });
});
