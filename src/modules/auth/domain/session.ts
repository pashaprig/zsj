/**
 * Admin session rules (sad.md §8 Authentication, data-model.md admin_session): a random token in
 * the `zsj_admin` cookie as `<token>.<sign-in time>`; valid for 7 days from sign-in, absolute, and
 * only under the stored password value it was opened with (fingerprint).
 */
export const SESSION_COOKIE_NAME = 'zsj_admin';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60_000;
/**
 * How long the browser keeps the cookie after the session itself expires. The 7-day limit stays
 * server-side; a cookie that outlives it lets the next Admin page tell «expired» from «none» (AC-09).
 */
export const SESSION_COOKIE_GRACE_MS = 30 * 24 * 60 * 60_000;

/** One server-side session record (a row of admin_session, minus its id). */
export type SessionRecord = {
  tokenHmac: string;
  passwordFingerprint: string;
  signedInAt: Date;
  expiresAt: Date;
};

export type SessionStatus = 'valid' | 'expired' | 'none';

export function sessionExpiry(signedInAt: Date): Date {
  return new Date(signedInAt.getTime() + SESSION_TTL_MS);
}

/**
 * `expired` lets the sign-in form show the «session ended» note — also after the record is gone,
 * judged by the cookie's sign-in time. A record under another fingerprint is simply `none` (AC-11).
 */
export function sessionStatus(input: {
  record?: SessionRecord;
  cookieSignedInAt?: Date;
  currentFingerprint: string;
  now: Date;
}): SessionStatus {
  const { record, cookieSignedInAt, currentFingerprint, now } = input;
  if (record) {
    if (record.passwordFingerprint !== currentFingerprint) return 'none';
    return now.getTime() < record.expiresAt.getTime() ? 'valid' : 'expired';
  }
  if (cookieSignedInAt && now.getTime() >= sessionExpiry(cookieSignedInAt).getTime()) return 'expired';
  return 'none';
}

const COOKIE_VALUE = /^([A-Za-z0-9_-]+)\.(\d{1,15})$/;

export function formatSessionCookieValue(token: string, signedInAt: Date): string {
  return `${token}.${signedInAt.getTime()}`;
}

export function parseSessionCookieValue(
  value: string | undefined,
): { token: string; signedInAt: Date } | null {
  const match = value ? COOKIE_VALUE.exec(value) : null;
  if (!match) return null;
  return { token: match[1]!, signedInAt: new Date(Number(match[2])) };
}
