import type { AttemptState } from '../domain/pause';
import type { SessionRecord } from '../domain/session';
import type { StoredPasswordValue } from '../domain/stored-password-value';

/** A session record as stored (a row of admin_session). */
export type StoredSession = SessionRecord & { id: string };

/** admin_session behind an in-process cache (feature ADR-0001). */
export interface SessionStore {
  insert(record: StoredSession): Promise<void>;
  /** Reads the in-process cache only — never the database. */
  findByTokenHmac(tokenHmac: string): StoredSession | undefined;
  deleteByTokenHmac(tokenHmac: string): Promise<void>;
  deleteExpired(now: Date): Promise<void>;
}

export interface PasswordHasher {
  hash(normalized: string): Promise<StoredPasswordValue>;
  verify(normalized: string, stored: StoredPasswordValue): Promise<boolean>;
}

/** Per-address sign-in attempt state, in process memory (sad.md §4 choice 4). */
export interface AttemptStore {
  get(key: string): AttemptState | undefined;
  set(key: string, state: AttemptState): void;
  clear(key: string): void;
}

export interface Clock {
  now(): Date;
}

/** Keyed hashing under the session secret — exists only when the configuration is available. */
export interface Keyring {
  newToken(): string;
  hmac(value: string): string;
  /** HMAC of the current stored password value: sessions opened under another value are void (AC-11). */
  readonly passwordFingerprint: string;
}

export type AuthEvent =
  | 'auth.sign_in.refused'
  | 'auth.sign_in.timing'
  | 'auth.pause.started'
  | 'auth.config.unavailable'
  | 'auth.client_address.missing'
  | 'auth.session_check.timing'
  | 'auth.warm_up.failed'
  | 'auth.session_store.failed'
  | 'auth.session_cleanup.failed';

/** Structured log lines — never the password, token, cookie value, secret or stored value. */
export interface AuthLog {
  event(name: AuthEvent, fields?: Record<string, string | number | boolean>): void;
}

/** The auth configuration as read at startup; unavailable means nobody signs in (AC-03). */
export type AuthConfigStatus =
  | { status: 'available'; storedPasswordValue: StoredPasswordValue; keyring: Keyring }
  | { status: 'unavailable' };
