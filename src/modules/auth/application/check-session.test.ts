import { describe, expect, it } from 'vitest';
import { SESSION_TTL_MS, formatSessionCookieValue, sessionExpiry } from '../domain/session';
import { checkSession } from './check-session';
import { availableConfig, fakeAuthLog, fakeClock, fakeKeyring, fakeSessionStore } from './fakes.test-helpers';
import type { AuthConfigStatus, SessionStore, StoredSession } from './ports';

const DAY = 24 * 60 * 60_000;

/** Only the cache read is allowed; any DB-backed method fails the test. */
function cacheOnly(store: SessionStore): SessionStore {
  const forbidden = () => {
    throw new Error('checkSession must not touch the database');
  };
  return { findByTokenHmac: (h) => store.findByTokenHmac(h), insert: forbidden, deleteByTokenHmac: forbidden, deleteExpired: forbidden };
}

function setup(opts: { config?: AuthConfigStatus } = {}) {
  const clock = fakeClock();
  const config = opts.config ?? availableConfig();
  const store = fakeSessionStore();
  const log = fakeAuthLog();
  const seed = (token: string, signedInAt: Date, fingerprint = 'fp-current') => {
    const row: StoredSession = {
      id: `id-${token}`,
      tokenHmac: `hmac(${token})`,
      passwordFingerprint: fingerprint,
      signedInAt,
      expiresAt: sessionExpiry(signedInAt),
    };
    store.rows.set(row.tokenHmac, row);
    return formatSessionCookieValue(token, signedInAt);
  };
  const check = (cookie: string | undefined) => checkSession(cookie, { config, sessions: cacheOnly(store), clock, log });
  return { clock, store, log, seed, check };
}

describe('checkSession — flow 3', () => {
  it('accepts a session signed in less than 7 days ago (AC-08)', () => {
    const { clock, seed, check } = setup();
    const signedInAt = new Date(clock.now().getTime() - 7 * DAY + 1000);
    expect(check(seed('a', signedInAt))).toEqual({
      kind: 'valid',
      session: { id: 'id-a', signedInAt, expiresAt: new Date(signedInAt.getTime() + SESSION_TTL_MS) },
    });
  });

  it("returns the stored session's id so a preview can be tied to it (F-1)", () => {
    const { clock, seed, check } = setup();
    const result = check(seed('b', clock.now()));
    expect(result.kind === 'valid' && result.session.id).toBe('id-b');
  });

  it('refuses every session while the configuration is unavailable (AC-03)', () => {
    const { clock, seed } = setup();
    const cookie = seed('a', clock.now());
    const unavailable = setup({ config: { status: 'unavailable' } });
    expect(unavailable.check(cookie)).toEqual({ kind: 'unavailable' });
    expect(unavailable.check(undefined)).toEqual({ kind: 'unavailable' });
  });

  it('calls a session from another stored password value signed out, with no expiry note (AC-11)', () => {
    const { clock, seed, check } = setup();
    expect(check(seed('a', clock.now(), 'fp-old'))).toEqual({ kind: 'none' });
  });

  it('accepts the same record under the configuration it was opened with', () => {
    const { clock, seed, check } = setup({ config: availableConfig(undefined, fakeKeyring('fp-old')) });
    expect(check(seed('a', clock.now(), 'fp-old')).kind).toBe('valid');
  });

  it('reports expired 7 days + 1 s after sign-in while the record still exists (AC-09)', () => {
    const { clock, seed, check } = setup();
    expect(check(seed('a', new Date(clock.now().getTime() - 7 * DAY - 1000)))).toEqual({ kind: 'expired' });
  });

  it('reports expired without a record when the cookie time is over 7 days old (AC-09)', () => {
    const { clock, check } = setup();
    expect(check(formatSessionCookieValue('gone', new Date(clock.now().getTime() - 8 * DAY)))).toEqual({ kind: 'expired' });
  });

  it('reports none without a record for a recent cookie, a garbage cookie or no cookie', () => {
    const { clock, check } = setup();
    expect(check(formatSessionCookieValue('gone', clock.now()))).toEqual({ kind: 'none' });
    expect(check('garbage')).toEqual({ kind: 'none' });
    expect(check(undefined)).toEqual({ kind: 'none' });
  });

  it('expires by the clock: valid today, expired once 7 days have passed', () => {
    const { clock, seed, check } = setup();
    const cookie = seed('a', clock.now());
    expect(check(cookie).kind).toBe('valid');
    clock.advance(7 * DAY);
    expect(check(cookie)).toEqual({ kind: 'expired' });
  });

  it('logs the check duration and never the cookie value', () => {
    const { clock, seed, check, log } = setup();
    const cookie = seed('secret-token', clock.now());
    check(cookie);
    expect(log.names()).toContain('auth.session_check.timing');
    expect(JSON.stringify(log.events)).not.toContain('secret-token');
  });
});
