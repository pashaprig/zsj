import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { testAuthConfig, TEST_SCRYPT_COST } from '../../../tests/helpers/auth-config';
import { seedAdminSession } from '../../../tests/helpers/auth-session';
import { createTestDb } from '../../../tests/helpers/db';
import { fakeAuthLog, fakeClock } from './application/fakes.test-helpers';
import { createAuth } from './infra/compose';
import { createScryptHasher } from './infra/scrypt-hasher';

const ADDR = '203.0.113.5';
const OLD_PASSWORD = 'correct horse battery';
const NEW_PASSWORD = 'новий пароль адміна';
const DAY = 24 * 60 * 60_000;

describe('auth module wired to real infra (AC-03, AC-10, AC-11)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.close();
  });
  beforeEach(async () => {
    await t.client.exec('DELETE FROM admin_session');
  });

  /** One «process»: its own config read, attempt map and session cache, sharing the test DB. */
  async function boot(env: { ADMIN_PASSWORD_HASH?: string; SESSION_SECRET?: string }, clock = fakeClock()) {
    const log = fakeAuthLog();
    const auth = createAuth({
      env,
      db: t.db,
      clock,
      log,
      hasher: createScryptHasher({ cost: TEST_SCRYPT_COST }),
      attemptMap: new Map(),
      sessionCache: new Map(),
    });
    await auth.warm();
    return { auth, log, clock };
  }

  const cookieOf = (r: Awaited<ReturnType<ReturnType<typeof createAuth>['signIn']>>) => {
    if (r.kind !== 'ok') throw new Error(`expected ok, got ${r.kind}`);
    return r.cookieValue;
  };

  it('signs in, then «Вийти» kills that session and its copy but not another one (AC-10)', async () => {
    const { env } = await testAuthConfig({ password: OLD_PASSWORD });
    const { auth } = await boot(env);
    const a = cookieOf(await auth.signIn({ password: OLD_PASSWORD, rawAddress: ADDR }));
    const copyOfA = `${a}`;
    const b = cookieOf(await auth.signIn({ password: OLD_PASSWORD, rawAddress: '198.51.100.7' }));
    expect(auth.checkSession(a).kind).toBe('valid');

    await auth.signOut(a);
    expect(auth.checkSession(a)).toEqual({ kind: 'none' });
    expect(auth.checkSession(copyOfA)).toEqual({ kind: 'none' });
    expect(auth.checkSession(b).kind).toBe('valid');
    const rows = await t.client.query('SELECT 1 FROM admin_session');
    expect(rows.rows).toHaveLength(1);
  });

  it('a restart with a new stored value ends old sessions; the old password is refused, the new one works (AC-11)', async () => {
    const before = await testAuthConfig({ password: OLD_PASSWORD });
    const first = await boot(before.env);
    const old = cookieOf(await first.auth.signIn({ password: OLD_PASSWORD, rawAddress: ADDR }));

    const after = await testAuthConfig({ password: NEW_PASSWORD });
    // Until the restart the previous value stays in force.
    expect(first.auth.checkSession(old).kind).toBe('valid');

    const second = await boot(after.env);
    expect(second.auth.checkSession(old)).toEqual({ kind: 'none' });
    expect(await second.auth.signIn({ password: OLD_PASSWORD, rawAddress: ADDR })).toEqual({
      kind: 'wrong',
      pauseStarted: false,
    });
    expect((await second.auth.signIn({ password: NEW_PASSWORD, rawAddress: ADDR })).kind).toBe('ok');
  });

  it('a freshly produced value for the same password also ends old sessions (AC-11)', async () => {
    const v1 = await testAuthConfig({ password: OLD_PASSWORD });
    const v2 = await testAuthConfig({ password: OLD_PASSWORD });
    expect(v1.env.ADMIN_PASSWORD_HASH).not.toBe(v2.env.ADMIN_PASSWORD_HASH);
    const first = await boot(v1.env);
    const old = cookieOf(await first.auth.signIn({ password: OLD_PASSWORD, rawAddress: ADDR }));
    const second = await boot(v2.env);
    expect(second.auth.checkSession(old)).toEqual({ kind: 'none' });
    expect((await second.auth.signIn({ password: OLD_PASSWORD, rawAddress: ADDR })).kind).toBe('ok');
  });

  it('warms the cache from the DB at startup: a session opened before the restart under the same value stays valid', async () => {
    const { env } = await testAuthConfig({ password: OLD_PASSWORD });
    const clock = fakeClock();
    const { cookie } = await seedAdminSession(t.db, {
      secret: env.SESSION_SECRET!,
      storedPasswordValue: env.ADMIN_PASSWORD_HASH!,
      signedInAt: new Date(clock.now().getTime() - DAY),
    });
    const { auth } = await boot(env, clock);
    expect(auth.checkSession(cookie).kind).toBe('valid');
  });

  it.each([
    ['a missing stored value', { storedPasswordValue: null }],
    ['a 31-character secret', { secret: 'x'.repeat(31) }],
    ['an unreadable stored value', { storedPasswordValue: 'scrypt:abc' }],
  ])('with %s nobody signs in and no existing session is accepted (AC-03)', async (_label, opts) => {
    const good = await testAuthConfig({ password: OLD_PASSWORD });
    const { cookie } = await seedAdminSession(t.db, {
      secret: good.env.SESSION_SECRET!,
      storedPasswordValue: good.env.ADMIN_PASSWORD_HASH!,
      signedInAt: new Date(),
    });
    const broken = await testAuthConfig({ password: OLD_PASSWORD, ...opts });
    const { auth, log } = await boot(broken.env);
    expect(auth.status()).toBe('unavailable');
    expect(await auth.signIn({ password: OLD_PASSWORD, rawAddress: ADDR })).toEqual({ kind: 'unavailable' });
    expect(auth.checkSession(cookie)).toEqual({ kind: 'unavailable' });
    expect(log.names()).toContain('auth.config.unavailable');
  });

  it('keeps checkSession p95 ≤ 20 ms on a warm cache (spec §6)', async () => {
    const { env } = await testAuthConfig({ password: OLD_PASSWORD });
    const { auth } = await boot(env);
    const cookie = cookieOf(await auth.signIn({ password: OLD_PASSWORD, rawAddress: ADDR }));
    const times: number[] = [];
    for (let i = 0; i < 200; i++) {
      const start = performance.now();
      expect(auth.checkSession(cookie).kind).toBe('valid');
      times.push(performance.now() - start);
    }
    times.sort((x, y) => x - y);
    expect(times[Math.ceil(0.95 * times.length) - 1]).toBeLessThanOrEqual(20);
  });

  it('survives a failing warm-up: logged, never thrown, empty cache, a retry scheduled', async () => {
    const { env } = await testAuthConfig({ password: OLD_PASSWORD });
    const log = fakeAuthLog();
    const broken = {
      select: () => {
        throw new Error('db down');
      },
    } as unknown as typeof t.db;
    const retries: Array<() => Promise<void>> = [];
    const auth = createAuth({
      env,
      db: broken,
      clock: fakeClock(),
      log,
      attemptMap: new Map(),
      sessionCache: new Map(),
      scheduleRetry: (retry) => void retries.push(retry),
    });
    await expect(auth.warm()).resolves.toBeUndefined();
    expect(log.names()).toContain('auth.warm_up.failed');
    expect(JSON.stringify(log.events)).not.toContain(env.SESSION_SECRET!);
    expect(retries).toHaveLength(1);
  });

  it('retries a failed warm-up until it succeeds; a session opened before the restart is then valid (AC-08, review F6)', async () => {
    const { env } = await testAuthConfig({ password: OLD_PASSWORD });
    const { auth: before } = await boot(env);
    const cookie = cookieOf(await before.signIn({ password: OLD_PASSWORD, rawAddress: ADDR }));

    let down = true;
    const flaky = new Proxy(t.db, {
      get: (target, prop, receiver) =>
        prop === 'select' && down
          ? () => {
              throw new Error('db down');
            }
          : Reflect.get(target, prop, receiver),
    });
    const retries: Array<() => Promise<void>> = [];
    const auth = createAuth({
      env,
      db: flaky,
      clock: fakeClock(),
      log: fakeAuthLog(),
      attemptMap: new Map(),
      sessionCache: new Map(),
      scheduleRetry: (retry) => void retries.push(retry),
    });
    await auth.warm();
    expect(auth.checkSession(cookie)).toEqual({ kind: 'none' });

    await retries.shift()!(); // still down → another retry is scheduled
    expect(retries).toHaveLength(1);
    down = false;
    await retries.shift()!();
    expect(auth.checkSession(cookie).kind).toBe('valid');
    expect(retries).toHaveLength(0);
  });
});
