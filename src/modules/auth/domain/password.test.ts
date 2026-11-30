import { describe, expect, it } from 'vitest';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, checkPasswordPolicy } from './password';

describe('checkPasswordPolicy (AC-12)', () => {
  it('has the 12–128 limits', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(12);
    expect(PASSWORD_MAX_LENGTH).toBe(128);
  });

  it('refuses 11 characters as too short, naming the lower limit', () => {
    expect(checkPasswordPolicy('a'.repeat(11))).toEqual({ ok: false, reason: 'too_short', limit: 12 });
  });

  it('accepts 12 and 128 characters', () => {
    expect(checkPasswordPolicy('a'.repeat(12))).toEqual({ ok: true, normalized: 'a'.repeat(12) });
    expect(checkPasswordPolicy('a'.repeat(128))).toEqual({ ok: true, normalized: 'a'.repeat(128) });
  });

  it('refuses 129 characters as too long, naming the upper limit', () => {
    expect(checkPasswordPolicy('a'.repeat(129))).toEqual({ ok: false, reason: 'too_long', limit: 128 });
  });

  it('counts a Cyrillic letter the same as a Latin one', () => {
    expect(checkPasswordPolicy('ї'.repeat(12)).ok).toBe(true);
    expect(checkPasswordPolicy('ї'.repeat(11))).toMatchObject({ ok: false, reason: 'too_short' });
  });

  it('normalizes to NFC before counting (e + combining acute is one character)', () => {
    expect(checkPasswordPolicy('é'.repeat(12))).toEqual({ ok: true, normalized: 'é'.repeat(12) });
    expect(checkPasswordPolicy('é'.repeat(11))).toMatchObject({ ok: false, reason: 'too_short' });
  });

  it('counts a character outside the BMP as one', () => {
    expect(checkPasswordPolicy('😀'.repeat(12)).ok).toBe(true);
    expect(checkPasswordPolicy('😀'.repeat(11))).toMatchObject({ ok: false, reason: 'too_short' });
    expect(checkPasswordPolicy('😀'.repeat(128)).ok).toBe(true);
  });

  it('keeps and counts leading, trailing and inner spaces', () => {
    expect(checkPasswordPolicy(' abc def ghi ')).toEqual({ ok: true, normalized: ' abc def ghi ' });
    expect(checkPasswordPolicy(' abc def g ')).toMatchObject({ ok: false, reason: 'too_short' }); // 11
    expect(checkPasswordPolicy(' abc def gh ').ok).toBe(true); // 12 — the spaces count
  });

  it('refuses an empty string as too short', () => {
    expect(checkPasswordPolicy('')).toEqual({ ok: false, reason: 'too_short', limit: 12 });
  });
});
