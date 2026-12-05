/**
 * The archive reads over Published Language variants (cover-archive sad.md §5, §8 Visibility): the year list,
 * a year's tiles, the Issue page variant, its articles and previous/next. Every query filters through
 * `publishedIn(language)` in SQL — never a copy of the rule and never post-filtering (QG-1).
 */
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { ArchiveYearReader } from '../application/archive-year';
import type { IssuePageReader } from '../application/issue-page';
import type { IssueKey } from '../domain/issue-key';
import type { Language } from '../domain/language';
import type { IssueDb } from './issue-store';
import { publishedIn } from './published-in';
import { article, issue, issueVariant } from './schema';

const keyColumns = { year: issue.year, low: issue.numberLow, high: issue.numberHigh };

export function createArchiveRepository(db: IssueDb): ArchiveYearReader & IssuePageReader {
  const keysOf = () =>
    db.select(keyColumns).from(issue).innerJoin(issueVariant, eq(issueVariant.issueId, issue.id));

  async function neighbour(
    lang: Language,
    key: IssueKey,
    dir: 'previous' | 'next',
  ): Promise<IssueKey | null> {
    const position = sql`(${issue.year}, ${issue.numberHigh})`;
    const here = sql`(${key.year}, ${key.high})`;
    const order =
      dir === 'previous'
        ? [desc(issue.year), desc(issue.numberHigh)]
        : [asc(issue.year), asc(issue.numberHigh)];
    const [row] = await keysOf()
      .where(
        and(publishedIn(lang), dir === 'previous' ? sql`${position} < ${here}` : sql`${position} > ${here}`),
      )
      .orderBy(...order)
      .limit(1);
    return row ?? null;
  }

  return {
    async publishedYears(lang) {
      const rows = await db
        .selectDistinct({ year: issue.year })
        .from(issue)
        .innerJoin(issueVariant, eq(issueVariant.issueId, issue.id))
        .where(publishedIn(lang))
        .orderBy(desc(issue.year));
      return rows.map((r) => r.year);
    },

    publishedVariantsOfYear(lang, year) {
      return keysOf().where(and(publishedIn(lang), eq(issue.year, year)));
    },

    async findPublishedVariant(lang, key) {
      const [row] = await db
        .select({ variantId: issueVariant.id })
        .from(issue)
        .innerJoin(issueVariant, eq(issueVariant.issueId, issue.id))
        .where(
          and(
            publishedIn(lang),
            eq(issue.year, key.year),
            eq(issue.numberLow, key.low),
            eq(issue.numberHigh, key.high),
          ),
        )
        .limit(1);
      return row ?? null;
    },

    articlesOf(variantId) {
      return db
        .select({ position: article.position, title: article.title, slug: article.slug })
        .from(article)
        .where(eq(article.variantId, variantId))
        .orderBy(asc(article.position));
    },

    async neighbours(lang, key) {
      const [previous, next] = await Promise.all([
        neighbour(lang, key, 'previous'),
        neighbour(lang, key, 'next'),
      ]);
      return { previous, next };
    },
  };
}
