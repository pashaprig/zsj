import { parseSessionCookieValue, sessionStatus } from '../domain/session';
import type { AuthConfigStatus, AuthLog, Clock, SessionStore } from './ports';

export type CheckSessionDeps = {
  config: AuthConfigStatus;
  sessions: Pick<SessionStore, 'findByTokenHmac'>;
  clock: Clock;
  log: AuthLog;
};

export type SessionCheck =
  | { kind: 'valid'; session: { id: string; signedInAt: Date; expiresAt: Date } }
  | { kind: 'none' }
  | { kind: 'expired' }
  | { kind: 'unavailable' };

/**
 * «Is this cookie a live Admin session?» (sad.md §6 flow 3). Synchronous and cache-only: the session
 * check never queries the database (feature ADR-0001, ≤ 20 ms p95).
 */
export function checkSession(cookieValue: string | undefined, deps: CheckSessionDeps): SessionCheck {
  const started = performance.now();
  const result = decide(cookieValue, deps);
  deps.log.event('auth.session_check.timing', { outcome: result.kind, ms: performance.now() - started });
  return result;
}

function decide(cookieValue: string | undefined, { config, sessions, clock }: CheckSessionDeps): SessionCheck {
  if (config.status !== 'available') return { kind: 'unavailable' };
  const cookie = parseSessionCookieValue(cookieValue);
  if (!cookie) return { kind: 'none' };
  const record = sessions.findByTokenHmac(config.keyring.hmac(cookie.token));
  const status = sessionStatus({
    record,
    cookieSignedInAt: cookie.signedInAt,
    currentFingerprint: config.keyring.passwordFingerprint,
    now: clock.now(),
  });
  if (status === 'valid' && record) {
    return { kind: 'valid', session: { id: record.id, signedInAt: record.signedInAt, expiresAt: record.expiresAt } };
  }
  return { kind: status === 'expired' ? 'expired' : 'none' };
}
