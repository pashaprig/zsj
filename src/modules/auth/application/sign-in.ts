import { newId } from '@/shared/ids';
import { UNKNOWN_ADDRESS_KEY, addressKey } from '../domain/address-key';
import { pauseStatus, recordWrongAttempt } from '../domain/pause';
import { safeReturnTarget } from '../domain/return-target';
import { formatSessionCookieValue, sessionExpiry } from '../domain/session';
import type { AttemptStore, AuthConfigStatus, AuthLog, Clock, PasswordHasher, SessionStore } from './ports';

export type SignInInput = { password: string; rawAddress: string | undefined; next?: string };

export type SignInDeps = {
  config: AuthConfigStatus;
  sessions: SessionStore;
  hasher: PasswordHasher;
  attempts: AttemptStore;
  clock: Clock;
  log: AuthLog;
};

export type SignInResult =
  | { kind: 'unavailable' }
  | { kind: 'empty' }
  | { kind: 'paused'; minutesLeft: number }
  | { kind: 'wrong'; pauseStarted: boolean }
  | { kind: 'ok'; cookieValue: string; expiresAt: Date; returnTo: string };

/**
 * Sign-in decision (sad.md §6 flow 1), in this order: unavailable → empty → paused → wrong → ok.
 * A paused address is refused before the password is checked, so a flood costs no hashing (AC-07).
 */
export async function signIn(input: SignInInput, deps: SignInDeps): Promise<SignInResult> {
  const started = deps.clock.now().getTime();
  const result = await decide(input, deps);
  deps.log.event('auth.sign_in.timing', { outcome: result.kind, ms: deps.clock.now().getTime() - started });
  return result;
}

async function decide(input: SignInInput, deps: SignInDeps): Promise<SignInResult> {
  const { config, sessions, hasher, attempts, clock, log } = deps;
  if (config.status !== 'available') return { kind: 'unavailable' };
  if (input.password === '') return { kind: 'empty' };

  const key = addressKey(input.rawAddress);
  if (key === UNKNOWN_ADDRESS_KEY) log.event('auth.client_address.missing');
  const state = attempts.get(key) ?? { wrongAt: [] };
  const pause = pauseStatus(state, clock.now().getTime());
  if (pause.paused) {
    log.event('auth.sign_in.refused', { addressKey: key, reason: 'paused' });
    return { kind: 'paused', minutesLeft: pause.minutesLeft };
  }

  const correct = await hasher.verify(input.password.normalize('NFC'), config.storedPasswordValue);
  const now = clock.now();
  if (!correct) {
    const recorded = recordWrongAttempt(state, now.getTime());
    attempts.set(key, recorded.state);
    log.event('auth.sign_in.refused', { addressKey: key, reason: 'wrong' });
    if (recorded.pauseStartedUntil !== undefined) {
      log.event('auth.pause.started', { addressKey: key, until: new Date(recorded.pauseStartedUntil).toISOString() });
    }
    return { kind: 'wrong', pauseStarted: recorded.pauseStartedUntil !== undefined };
  }

  const token = config.keyring.newToken();
  const expiresAt = sessionExpiry(now);
  await sessions.insert({
    id: newId(),
    tokenHmac: config.keyring.hmac(token),
    passwordFingerprint: config.keyring.passwordFingerprint,
    signedInAt: now,
    expiresAt,
  });
  await sessions.deleteExpired(now);
  attempts.clear(key);
  return { kind: 'ok', cookieValue: formatSessionCookieValue(token, now), expiresAt, returnTo: safeReturnTarget(input.next) };
}
