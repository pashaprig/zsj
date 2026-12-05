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
  for (let i = 0; i < numbers.length; i += CHUNK)
    await db.insert(issueNumber).values(numbers.slice(i, i + CHUNK));
  for (let i = 0; i < variants.length; i += CHUNK)
    await db.insert(issueVariant).values(variants.slice(i, i + CHUNK));
}

export type VisibilityMix = Record<
  'r9' | 'r10' | 'r78' | 'r11' | 'r12' | 'r13' | 'r2025_24' | 'r2021_3' | 'u2024_5',
  SeededIssue
>;

/**
 * QG-1 visibility mix (cover-archive data-model.md §Test fixtures, AC-01, AC-07, AC-08): Published, unpublished
 * and other-language variants of the same years and numbers. Each Published ru variant of 2026 gets 3 articles.
 * - 2026: ru №7–8, №9, №10, №11, №13 Published; ru №12 unpublished; uk №11 unpublished; uk №13 Published
 * - 2025: ru №24 Published; 2024: uk №5 unpublished only (a year filled only by an unpublished variant)
 * - 2021: ru №3 Published (Russian only)
 */
export async function seedVisibilityMix(db: SeedDb): Promise<VisibilityMix> {
  const { seedArticles } = await import('./seed-articles');
  const ru = (published: boolean): SeedVariant => ({ language: 'ru', published });
  const mix = {
    r78: await seedIssue(db, { year: 2026, numbers: [7, 8], variants: [ru(true)] }),
    r9: await seedIssue(db, { year: 2026, numbers: [9], variants: [ru(true)] }),
    r10: await seedIssue(db, { year: 2026, numbers: [10], variants: [ru(true)] }),
    r11: await seedIssue(db, {
      year: 2026,
      numbers: [11],
      variants: [ru(true), { language: 'uk', published: false }],
    }),
    r12: await seedIssue(db, { year: 2026, numbers: [12], variants: [ru(false)] }),
    r13: await seedIssue(db, {
      year: 2026,
      numbers: [13],
      variants: [ru(true), { language: 'uk', published: true }],
    }),
    r2025_24: await seedIssue(db, { year: 2025, numbers: [24], variants: [ru(true)] }),
    r2021_3: await seedIssue(db, { year: 2021, numbers: [3], variants: [ru(true)] }),
    u2024_5: await seedIssue(db, {
      year: 2024,
      numbers: [5],
      variants: [{ language: 'uk', published: false }],
    }),
  };
  for (const s of [mix.r78, mix.r9, mix.r10, mix.r11, mix.r13]) {
    await seedArticles(db, {
      variantId: s.variantIds.ru!,
      language: 'ru',
      articles: [{ title: 'Test article 1' }, { title: 'Test article 2' }, { title: 'Test article 3' }],
    });
  }
  return mix;
}
