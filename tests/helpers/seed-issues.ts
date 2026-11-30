import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { issue, issueNumber, issueVariant } from '@/shared/db/schema';
import type * as schema from '@/shared/db/schema';
import { newId } from '@/shared/ids';

/** Any Drizzle client over the app schema — PGlite in tests, node-postgres elsewhere. */
export type SeedDb = PgDatabase<PgQueryResultHKT, typeof schema>;

export type SeedVariant = { language: 'uk' | 'ru'; published?: boolean };
export type SeedIssueInput = { year: number; numbers: number[]; variants?: SeedVariant[] };
export type SeededIssue = {
  issueId: string;
  /** Variant id per language. */
  variantIds: Partial<Record<'uk' | 'ru', string>>;
  /** cover_version per language. */
  coverVersions: Partial<Record<'uk' | 'ru', string>>;
};

/**
 * Insert one Issue, the numbers it holds and its Language variants (data-model.md §Test fixtures).
 * Ids and cover versions are fresh `newId()`s; `published: true` sets `published_at` to now.
 */
export async function seedIssue(db: SeedDb, input: SeedIssueInput): Promise<SeededIssue> {
  const issueId = newId();
  const numbers = [...input.numbers].sort((a, b) => a - b);
  await db.insert(issue).values({
    id: issueId,
    year: input.year,
    numberLow: numbers[0]!,
    numberHigh: numbers[numbers.length - 1]!,
  });
  await db.insert(issueNumber).values(numbers.map((number) => ({ year: input.year, number, issueId })));

  const seeded: SeededIssue = { issueId, variantIds: {}, coverVersions: {} };
  for (const v of input.variants ?? []) {
    const id = newId();
    const coverVersion = newId();
    await db.insert(issueVariant).values({
      id,
      issueId,
      language: v.language,
      coverVersion,
      publishedAt: v.published ? new Date() : null,
    });
    seeded.variantIds[v.language] = id;
    seeded.coverVersions[v.language] = coverVersion;
  }
  return seeded;
}

/** Years that carry the double issue №7–8 in the scale fixture. */
const DOUBLE_ISSUE_YEARS = new Set([2005, 2010, 2015, 2020, 2025]);
const SCALE_ISSUES = 600;

/**
 * 600 Issues for the list latency check and cover-archive QG-2: every number 1–24 from 2002 on, a double №7–8
 * in a few years, Russian-only (published) before 2022, both languages afterwards (Ukrainian unpublished).
 * The double issues free a few slots, so the last Issues spill into 2027 (next year is a valid Issue year).
 */
export async function seedIssueScale(db: SeedDb): Promise<void> {
  const issues: (typeof issue.$inferInsert)[] = [];
  const numbers: (typeof issueNumber.$inferInsert)[] = [];
  const variants: (typeof issueVariant.$inferInsert)[] = [];
  const publishedAt = new Date();

  for (let year = 2002; issues.length < SCALE_ISSUES; year++) {
    for (let n = 1; n <= 24 && issues.length < SCALE_ISSUES; n++) {
      const held = DOUBLE_ISSUE_YEARS.has(year) && n === 7 ? [7, 8] : [n];
      if (DOUBLE_ISSUE_YEARS.has(year) && n === 8) continue;
      const id = newId();
      issues.push({ id, year, numberLow: held[0]!, numberHigh: held[held.length - 1]! });
      for (const number of held) numbers.push({ year, number, issueId: id });
      variants.push({ id: newId(), issueId: id, language: 'ru', coverVersion: newId(), publishedAt });
      if (year >= 2022) variants.push({ id: newId(), issueId: id, language: 'uk', coverVersion: newId() });
    }
  }

  const CHUNK = 200;
  for (let i = 0; i < issues.length; i += CHUNK) await db.insert(issue).values(issues.slice(i, i + CHUNK));
  for (let i = 0; i < numbers.length; i += CHUNK) await db.insert(issueNumber).values(numbers.slice(i, i + CHUNK));
  for (let i = 0; i < variants.length; i += CHUNK) await db.insert(issueVariant).values(variants.slice(i, i + CHUNK));
}
