import { NotFoundError } from '@/shared/errors';
import { compareIssues, formatIssueKey, formatIssueLabel, parseYear, type IssueKey } from '../domain/issue-key';
import { coverPath, otherLanguage, type Language } from '../domain/language';

/** Read port over Published Language variants (implemented by infra over issue / issue_variant). */
export interface ArchiveYearReader {
  /** Years that have at least one Published variant in `lang`, newest first. */
  publishedYears(lang: Language): Promise<number[]>;
  /** Keys of the Published variants in `lang` of `year`, any order. */
  publishedVariantsOfYear(lang: Language, year: number): Promise<IssueKey[]>;
}

export type IssueTileView = { key: string; label: string; thumbUrl: string };

export type ArchiveYearView = {
  year: number;
  /** Years with a Published variant in this language, newest first (the year switcher). */
  years: number[];
  /** Newest first; a double issue sorts by its higher number. */
  tiles: IssueTileView[];
  /** The other language has a Published variant in this year (alternate link, AC-11). */
  counterpartYear: boolean;
};

export type ResolvedArchive = { kind: 'year'; year: number } | { kind: 'empty' };

/** The archive year page (SCR-01): a year with nothing Published, or not a year at all, is not found. */
export async function listArchiveYear(
  reader: ArchiveYearReader,
  lang: Language,
  segment: string,
  now: Date = new Date(),
): Promise<ArchiveYearView> {
  const year = parseYear(segment, now);
  if (year === null) throw new NotFoundError('Archive year not found');
  const years = await reader.publishedYears(lang);
  if (!years.includes(year)) throw new NotFoundError('Archive year not found');
  const [keys, otherYears] = await Promise.all([
    reader.publishedVariantsOfYear(lang, year),
    reader.publishedYears(otherLanguage(lang)),
  ]);
  return {
    year,
    years,
    tiles: [...keys].sort(compareIssues).map((key) => ({
      key: formatIssueKey(key),
      label: formatIssueLabel(key),
      thumbUrl: coverPath(lang, key, 'thumb'),
    })),
    counterpartYear: otherYears.includes(year),
  };
}

/** The archive root: the hinted year when it has a Published variant, else the newest year, else empty. */
export async function resolveArchiveYear(
  reader: ArchiveYearReader,
  lang: Language,
  hint: string | undefined,
  now: Date = new Date(),
): Promise<ResolvedArchive> {
  const years = await reader.publishedYears(lang);
  const newest = years[0];
  if (newest === undefined) return { kind: 'empty' };
  const hinted = hint === undefined ? null : parseYear(hint, now);
  return { kind: 'year', year: hinted !== null && years.includes(hinted) ? hinted : newest };
}
