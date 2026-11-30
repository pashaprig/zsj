import { describe, expect, it } from 'vitest';
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  formatSessionCookieValue,
  parseSessionCookieValue,
  sessionExpiry,
  sessionStatus,
  type SessionRecord,
} from './session';

const DAY = 24 * 60 * 60_000;
const NOW = new Date('2026-11-28T12:00:00Z');
const FP = 'current-fingerprint';
const TOKEN = 'A'.repeat(43);

function record(signedInAt: Date, fingerprint = FP): SessionRecord {
  return { tokenHmac: 'h', passwordFingerprint: fingerprint, signedInAt, expiresAt: sessionExpiry(signedInAt) };
}

describe('session constants', () => {
  it('uses the zsj_admin cookie and a 7-day absolute validity', () => {
    expect(SESSION_COOKIE_NAME).toBe('zsj_admin');
    expect(SESSION_TTL_MS).toBe(7 * DAY);
    expect(sessionExpiry(NOW).getTime()).toBe(NOW.getTime() + 7 * DAY);
  });
});

describe('sessionStatus (AC-08, AC-09, AC-11)', () => {
  it('is valid when signed in 7 days − 1 s ago (AC-08)', () => {
    const r = record(new Date(NOW.getTime() - 7 * DAY + 1000));
    expect(sessionStatus({ record: r, currentFingerprint: FP, now: NOW })).toBe('valid');
  });

  it('is expired 7 days + 1 s after sign-in however recently it was used — absolute, not sliding (AC-09)', () => {
    const r = record(new Date(NOW.getTime() - 7 * DAY - 1000));
    expect(sessionStatus({ record: r, currentFingerprint: FP, now: NOW })).toBe('expired');
  });

  it('is expired at exactly 7 days', () => {
    const r = record(new Date(NOW.getTime() - 7 * DAY));
    expect(sessionStatus({ record: r, currentFingerprint: FP, now: NOW })).toBe('expired');
  });

  it('is none when the record was made under another stored password value (AC-11)', () => {
    const r = record(new Date(NOW.getTime() - DAY), 'old-fingerprint');
    expect(sessionStatus({ record: r, currentFingerprint: FP, now: NOW })).toBe('none');
    const old = record(new Date(NOW.getTime() - 8 * DAY), 'old-fingerprint');
    expect(sessionStatus({ record: old, currentFingerprint: FP, now: NOW })).toBe('none');
  });

  it('is expired without a record when the cookie says sign-in was over 7 days ago', () => {
    const cookieSignedInAt = new Date(NOW.getTime() - 7 * DAY - 1000);
    expect(sessionStatus({ cookieSignedInAt, currentFingerprint: FP, now: NOW })).toBe('expired');
  });

  it('is none without a record for a recent or missing cookie time', () => {
    expect(sessionStatus({ cookieSignedInAt: new Date(NOW.getTime() - DAY), currentFingerprint: FP, now: NOW })).toBe(
      'none',
    );
    expect(sessionStatus({ currentFingerprint: FP, now: NOW })).toBe('none');
  });
});

describe('session cookie value', () => {
  it('round-trips <token>.<sign-in time>', () => {
    const text = formatSessionCookieValue(TOKEN, NOW);
    expect(text).toBe(`${TOKEN}.${NOW.getTime()}`);
    const parsed = parseSessionCookieValue(text);
    expect(parsed?.token).toBe(TOKEN);
    expect(parsed?.signedInAt.getTime()).toBe(NOW.getTime());
  });

  it.each([
    ['undefined', undefined],
    ['empty', ''],
    ['no dot', TOKEN],
    ['empty token', `.${NOW.getTime()}`],
    ['empty time', `${TOKEN}.`],
    ['non-numeric time', `${TOKEN}.abc`],
    ['negative time', `${TOKEN}.-5`],
    ['two dots', `${TOKEN}.1.2`],
    ['token outside base64url', `${'A'.repeat(42)}+.${NOW.getTime()}`],
  ])('returns null for %s', (_label, text) => {
    expect(parseSessionCookieValue(text)).toBeNull();
  });
});
