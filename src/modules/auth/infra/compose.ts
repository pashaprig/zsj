import { getDb } from '@/shared/db';
import { getEnv } from '@/shared/env';
import { checkSession, type SessionCheck } from '../application/check-session';
import type { AuthLog, Clock, PasswordHasher, StoredSession } from '../application/ports';
import { signIn, type SignInInput, type SignInResult } from '../application/sign-in';
import { signOut } from '../application/sign-out';
import type { AttemptState } from '../domain/pause';
import { readAuthConfig } from './auth-config';
import { createMemoryAttemptStore } from './memory-attempt-store';
import { createScryptHasher } from './scrypt-hasher';
import { createSessionStore, warmSessionCache } from './session-cache';
import { createSessionRepository, type SessionDb } from './session-repository';

export type AuthOptions = {
  env: { ADMIN_PASSWORD_HASH?: string; SESSION_SECRET?: string };
  db: SessionDb;
  clock?: Clock;
  log?: AuthLog;
  hasher?: PasswordHasher;
  /** Defaults to the per-process map / cache on globalThis. */
  attemptMap?: Map<string, AttemptState>;
  sessionCache?: Map<string, StoredSession>;
  /** Runs a retry of a failed warm-up later; defaults to WARM_UP_RETRY_MS on an unref'd timer. */
  scheduleRetry?: (retry: () => Promise<void>) => void;
};

/** How long a failed session warm-up waits before it tries again (review 2026-11-28 F6). */
export const WARM_UP_RETRY_MS = 5_000;

const retryLater = (retry: () => Promise<void>) =>
  void setTimeout(() => void retry(), WARM_UP_RETRY_MS).unref();

const systemClock: Clock = { now: () => new Date() };

/** One JSON line per event on stdout — no password, token, cookie value, secret or stored value. */
const stdoutLog: AuthLog = {
  event: (name, fields = {}) =>
    console.log(JSON.stringify({ ts: new Date().toISOString(), event: name, ...fields })),
};

/** The auth use cases bound to their infra. The configuration is read once, here — a «process». */
export function createAuth(opts: AuthOptions) {
  const clock = opts.clock ?? systemClock;
  const log = opts.log ?? stdoutLog;
  const config = readAuthConfig(opts.env, log);
  const repo = createSessionRepository(opts.db);
  const sessions = createSessionStore(repo, opts.sessionCache);
  const hasher = opts.hasher ?? createScryptHasher();
  const attempts = createMemoryAttemptStore(clock, opts.attemptMap);

  const scheduleRetry = opts.scheduleRetry ?? retryLater;
  async function warm(): Promise<void> {
    if (config.status !== 'available') return;
    try {
      await warmSessionCache(repo, config.keyring.passwordFingerprint, clock.now(), opts.sessionCache);
    } catch (err) {
      log.event('auth.warm_up.failed', { error: err instanceof Error ? err.name : 'unknown' });
      scheduleRetry(warm);
    }
  }

  return {
    status: (): 'available' | 'unavailable' => config.status,
    signIn: (input: SignInInput): Promise<SignInResult> =>
      signIn(input, { config, sessions, hasher, attempts, clock, log }),
    checkSession: (cookieValue: string | undefined): SessionCheck =>
      checkSession(cookieValue, { config, sessions, clock, log }),
    signOut: (cookieValue: string | undefined): Promise<void> => signOut(cookieValue, { config, sessions }),
    /**
     * Startup warm-up (sad.md §6 flow 5); a failure is logged, never thrown — the public site must boot —
     * and retried every few seconds until it succeeds, so one failed start does not sign every Admin out
     * until the next restart (review 2026-11-28 F6).
     */
    warm,
  };
}

export type Auth = ReturnType<typeof createAuth>;

const GLOBAL_KEY = Symbol.for('zsj.auth.instance');
type WithAuth = typeof globalThis & { [GLOBAL_KEY]?: Auth };

/** The process-wide instance, built lazily on first use (never at import or build time). */
export function getAuth(): Auth {
  const g = globalThis as WithAuth;
  return (g[GLOBAL_KEY] ??= createAuth({ env: getEnv(), db: getDb() }));
}
