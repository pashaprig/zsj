import { createHash } from 'node:crypto';
import type { AttemptState } from '../domain/pause';
import type { StoredPasswordValue } from '../domain/stored-password-value';
import type {
  AttemptStore,
  AuthConfigStatus,
  AuthLog,
  Clock,
  Keyring,
  PasswordHasher,
  SessionStore,
  StoredSession,
} from './ports';

/** A Clock that only moves when told to. */
export function fakeClock(start: Date | string = '2026-11-28T12:00:00Z') {
  let t = new Date(start).getTime();
  return {
    now: () => new Date(t),
    advance(ms: number) {
      t += ms;
    },
  } satisfies Clock & { advance(ms: number): void };
}

/** In-memory SessionStore; `rows` is the «table», `findByTokenHmac` reads it without I/O like the cache. */
export function fakeSessionStore(initial: StoredSession[] = []) {
  const rows = new Map(initial.map((r) => [r.tokenHmac, r]));
  const store: SessionStore & { rows: Map<string, StoredSession>; deleteExpiredCalls: Date[] } = {
    rows,
    deleteExpiredCalls: [],
    async insert(record) {
      if (rows.has(record.tokenHmac)) throw new Error('duplicate token_hmac');
      rows.set(record.tokenHmac, record);
    },
    findByTokenHmac: (hmac) => rows.get(hmac),
    async deleteByTokenHmac(hmac) {
      rows.delete(hmac);
    },
    async deleteExpired(now) {
      store.deleteExpiredCalls.push(now);
      for (const [k, r] of rows) if (r.expiresAt.getTime() <= now.getTime()) rows.delete(k);
    },
  };
  return store;
}

/** The fake «hash» (not scrypt): SHA-256 of the normalized password — 32 bytes, like a real stored value. */
export const fakeHashOf = (normalized: string): Uint8Array =>
  new Uint8Array(createHash('sha256').update(normalized).digest());
const FAKE_SALT = Uint8Array.from({ length: 16 }, (_, i) => i + 1);

/** A fake PasswordHasher in the stored value's real shape. Counts calls so tests can prove the password was never checked. */
export function fakePasswordHasher() {
  const calls = { hash: 0, verify: 0 };
  const hasher: PasswordHasher & { calls: typeof calls } = {
    calls,
    async hash(normalized) {
      calls.hash++;
      return { N: 16384, r: 8, p: 1, salt: FAKE_SALT, hash: fakeHashOf(normalized) };
    },
    async verify(normalized, stored) {
      calls.verify++;
      return Buffer.from(stored.hash).equals(Buffer.from(fakeHashOf(normalized)));
    },
  };
  return hasher;
}

export function fakeAttemptStore() {
  const states = new Map<string, AttemptState>();
  const store: AttemptStore & { states: Map<string, AttemptState> } = {
    states,
    get: (key) => states.get(key),
    set: (key, state) => void states.set(key, state),
    clear: (key) => void states.delete(key),
  };
  return store;
}

/** A Keyring whose tokens are t1, t2, … and whose HMAC is a readable prefix. */
export function fakeKeyring(passwordFingerprint = 'fp-current'): Keyring {
  let n = 0;
  return {
    newToken: () => `t${++n}`,
    hmac: (value) => `hmac(${value})`,
    passwordFingerprint,
  };
}

export function fakeAuthLog() {
  const events: { name: string; fields: Record<string, unknown> }[] = [];
  const log: AuthLog & { events: typeof events; names(): string[] } = {
    events,
    event: (name, fields = {}) => void events.push({ name, fields }),
    names: () => events.map((e) => e.name),
  };
  return log;
}

/** An «available» configuration whose stored value is the fake hash of `password`. */
export function availableConfig(
  password = 'correct horse battery',
  keyring = fakeKeyring(),
): AuthConfigStatus {
  const storedPasswordValue: StoredPasswordValue = {
    N: 16384,
    r: 8,
    p: 1,
    salt: FAKE_SALT,
    hash: fakeHashOf(password.normalize('NFC')),
  };
  return { status: 'available', storedPasswordValue, keyring };
}
