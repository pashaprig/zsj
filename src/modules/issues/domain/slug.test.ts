import { describe, expect, it } from 'vitest';
import { slugify, withFreeSuffix } from './slug';

describe('slugify', () => {
  it('transliterates Russian by the fixed table: «Бронхит» -> bronhit (sad.md Flow 3, AC-18)', () => {
    expect(slugify('Бронхит', 'ru')).toBe('bronhit');
    expect(slugify('БРОНХИТ', 'ru')).toBe('bronhit');
    expect(slugify('Лечение бронхита', 'ru')).toBe('lechenie-bronhita');
  });

  it('transliterates Ukrainian by the national table (Resolution No. 55)', () => {
    expect(slugify('Здоровий спосіб життя', 'uk')).toBe('zdorovyi-sposib-zhyttia');
    expect(slugify('Бронхіт', 'uk')).toBe('bronkhit');
  });

  it('lower-cases, joins words with one hyphen and drops punctuation, no edge hyphens', () => {
    expect(slugify('  Кашель,   насморк!  ', 'ru')).toBe('kashel-nasmork');
  });

  it('keeps digits', () => {
    expect(slugify('Грипп 2026', 'ru')).toBe('gripp-2026');
  });

  it('cuts at the last whole word that fits in 60 chars, no trailing hyphen (AC-18)', () => {
    const title = Array(10).fill('Бронхит').join(' ');
    const slug = slugify(title, 'ru');
    expect(slug).toBe(Array(7).fill('bronhit').join('-'));
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith('-')).toBe(false);
  });

  it('cuts a single word longer than 60 at 60 characters', () => {
    expect(slugify('а'.repeat(70), 'ru')).toBe('a'.repeat(60));
  });

  it('falls back to «article» when nothing survives transliteration', () => {
    expect(slugify('!!! ???', 'ru')).toBe('article');
    expect(slugify('', 'uk')).toBe('article');
  });
});

describe('withFreeSuffix', () => {
  it('returns the base when free', () => {
    expect(withFreeSuffix('bronhit', new Set())).toBe('bronhit');
  });

  it('gives -2, then -3, the first free one (AC-15b)', () => {
    expect(withFreeSuffix('bronhit', new Set(['bronhit']))).toBe('bronhit-2');
    expect(withFreeSuffix('bronhit', new Set(['bronhit', 'bronhit-2']))).toBe('bronhit-3');
    expect(withFreeSuffix('bronhit', new Set(['bronhit', 'bronhit-3']))).toBe('bronhit-2');
  });

  it('keeps the suffixed result within 60 characters', () => {
    const base = 'a'.repeat(60);
    const result = withFreeSuffix(base, new Set([base]));
    expect(result.length).toBeLessThanOrEqual(60);
    expect(result.endsWith('-2')).toBe(true);
    expect(result).not.toBe(base);
  });
});
