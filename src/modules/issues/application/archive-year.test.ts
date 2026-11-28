import { describe, expect, it } from 'vitest';
import { NotFoundError } from '@/shared/errors';
import { parseIssueKey, type IssueKey } from '../domain/issue-key';
import type { Language } from '../domain/language';
import { listArchiveYear, resolveArchiveYear, type ArchiveYearReader } from './archive-year';

const NOW = new Date('2026-11-28T12:00:00Z');

/** In-memory fake: the Published variants per language, as issue keys. */
function fakeReader(published: Partial<Record<Language, string[]>>): ArchiveYearReader {
  const keys = (lang: Language): IssueKey[] => (published[lang] ?? []).map((k) => parseIssueKey(k)!);
  return {
    async publishedYears(lang) {
      return [...new Set(keys(lang).map((k) => k.year))].sort((a, b) => b - a);
    },
    async publishedVariantsOfYear(lang, year) {
      return keys(lang).filter((k) => k.year === year);
    },
  };
}

const reader = fakeReader({
  ru: ['2026-09', '2026-07-08', '2026-10', '2025-05', '2025-01', '2024-12'],
  uk: ['2026-11', '2024-03'],
});

describe('listArchiveYear', () => {
  it('AC-01: shows the Published variants of the year newest first, a double issue by its higher number', async () => {
    const view = await listArchiveYear(reader, 'ru', '2026', NOW);
    expect(view.year).toBe(2026);
    expect(view.tiles.map((t) => t.label)).toEqual(['№10, 2026', '№9, 2026', '№7\u20138, 2026']);
    expect(view.tiles[2]).toEqual({
      key: '2026-07-08',
      label: '№7\u20138, 2026',
      thumbUrl: '/covers/ru/2026-07-08/thumb',
    });
  });

  it('AC-02: the year switcher lists only years with a Published variant, newest first', async () => {
    const view = await listArchiveYear(reader, 'ru', '2025', NOW);
    expect(view.year).toBe(2025);
    expect(view.years).toEqual([2026, 2025, 2024]);
    expect(view.tiles.map((t) => t.key)).toEqual(['2025-05', '2025-01']);
  });

  it.each(['2023', '1990', '3000', 'abcd', '<b>', '2026-11', ''])(
    'AC-03: %j → NotFoundError that never echoes the segment',
    async (segment) => {
      const err = await listArchiveYear(reader, 'ru', segment, NOW).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(NotFoundError);
      if (segment) expect((err as Error).message).not.toContain(segment);
    },
  );

  it('AC-03: a year only the other language fills is not found', async () => {
    await expect(listArchiveYear(reader, 'uk', '2025', NOW)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('AC-11: flags the counterpart year when the other language has a Published variant in it', async () => {
    expect((await listArchiveYear(reader, 'ru', '2026', NOW)).counterpartYear).toBe(true);
    expect((await listArchiveYear(reader, 'ru', '2024', NOW)).counterpartYear).toBe(true);
    expect((await listArchiveYear(reader, 'ru', '2025', NOW)).counterpartYear).toBe(false);
  });
});

describe('resolveArchiveYear', () => {
  it('AC-02: without a hint the archive shows the newest year', async () => {
    expect(await resolveArchiveYear(reader, 'ru', undefined, NOW)).toEqual({ kind: 'year', year: 2026 });
  });

  it('AC-04: a language with nothing Published resolves to the empty archive', async () => {
    const empty = fakeReader({ uk: ['2026-11'] });
    expect(await resolveArchiveYear(empty, 'ru', undefined, NOW)).toEqual({ kind: 'empty' });
    expect(await resolveArchiveYear(empty, 'ru', '2026', NOW)).toEqual({ kind: 'empty' });
  });

  it('AC-09: a hint year with a Published variant is kept', async () => {
    expect(await resolveArchiveYear(reader, 'ru', '2025', NOW)).toEqual({ kind: 'year', year: 2025 });
  });

  it.each(['2023', 'abc', '1990', '', '2026-11'])(
    'AC-09: hint %j without a Published variant falls back to the newest year, never not-found',
    async (hint) => {
      expect(await resolveArchiveYear(reader, 'ru', hint, NOW)).toEqual({ kind: 'year', year: 2026 });
    },
  );

  it('AC-09: the uk archive with no variant in the hinted year shows its newest year', async () => {
    expect(await resolveArchiveYear(reader, 'uk', '2025', NOW)).toEqual({ kind: 'year', year: 2026 });
  });
});
