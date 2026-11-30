import { parseSessionCookieValue } from '../domain/session';
import type { AuthConfigStatus, SessionStore } from './ports';

/**
 * «Вийти» (sad.md §6 flow 4): deletes the session record, so this session — and any copy of its
 * cookie — stops working in every browser. Idempotent; other sessions are untouched (AC-10).
 */
export async function signOut(
  cookieValue: string | undefined,
  deps: { config: AuthConfigStatus; sessions: Pick<SessionStore, 'deleteByTokenHmac'> },
): Promise<void> {
  if (deps.config.status !== 'available') return;
  const cookie = parseSessionCookieValue(cookieValue);
  if (!cookie) return;
  await deps.sessions.deleteByTokenHmac(deps.config.keyring.hmac(cookie.token));
}
