/* eslint-disable no-restricted-imports -- test fixture (data-model.md §Test fixtures) writes through the real repository */
import { createHmac, randomBytes } from 'node:crypto';
import type { StoredSession } from '@/modules/auth/application/ports';
import { createSessionRepository, type SessionDb } from '@/modules/auth/infra/session-repository';
import { formatSessionCookieValue, sessionExpiry } from '@/modules/auth/domain/session';
import { newId } from '@/shared/ids';

/**
 * Insert one admin_session row through the real repository, keyed the production way
 * (HMAC-SHA256 under `secret`), and return the token + the cookie a browser would send.
 */
export async function seedAdminSession(
  db: SessionDb,
  opts: { secret: string; storedPasswordValue: string; signedInAt: Date; token?: string },
): Promise<{ token: string; cookie: string; row: StoredSession }> {
  const token = opts.token ?? randomBytes(32).toString('base64url');
  const hmac = (v: string) => createHmac('sha256', opts.secret).update(v).digest('base64url');
  const row: StoredSession = {
    id: newId(),
    tokenHmac: hmac(token),
    passwordFingerprint: hmac(opts.storedPasswordValue),
    signedInAt: opts.signedInAt,
    expiresAt: sessionExpiry(opts.signedInAt),
  };
  await createSessionRepository(db).insert(row);
  return { token, cookie: formatSessionCookieValue(token, opts.signedInAt), row };
}
