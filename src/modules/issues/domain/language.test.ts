import { describe, expect, it } from 'vitest';
import { coverPath, isLanguage, otherLanguage, parseCoverSize } from './language';

describe('Language', () => {
  it('recognises uk and ru only', () => {
    expect(isLanguage('uk')).toBe(true);
    expect(isLanguage('ru')).toBe(true);
    expect(isLanguage('en')).toBe(false);
    expect(isLanguage('UK')).toBe(false);
    expect(isLanguage('')).toBe(false);
  });

  it('maps each language to the other one', () => {
    expect(otherLanguage('uk')).toBe('ru');
    expect(otherLanguage('ru')).toBe('uk');
  });
});

describe('CoverSize', () => {
  it('parses full and thumb only', () => {
    expect(parseCoverSize('full')).toBe('full');
    expect(parseCoverSize('thumb')).toBe('thumb');
    expect(parseCoverSize('large')).toBeNull();
    expect(parseCoverSize('')).toBeNull();
  });
});

describe('coverPath', () => {
  it('builds /covers/<lang>/<key>/<size> from the readable key, never an id', () => {
    expect(coverPath('ru', { year: 2026, low: 7, high: 8 }, 'thumb')).toBe('/covers/ru/2026-07-08/thumb');
    expect(coverPath('uk', { year: 2026, low: 11, high: 11 }, 'full')).toBe('/covers/uk/2026-11/full');
  });
});
