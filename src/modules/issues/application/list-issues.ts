/**
 * The Admin list of Issues (sad.md flow 5, AC-07; api-sync-report §C IssueList): year headings newest first,
 * the open year's Issues by higher number with each language's state. Only the open year is read.
 */
import { formatIssueKey, formatIssueLabel, type IssueKey } from '../domain/issue-key';
import type { Language } from '../domain/language';
import { variantState, type VariantState } from '../domain/variant-state';
import type { ArticleCounts, IssueListReader } from './admin-ports';

export type IssueList = {
  years: number[];
  /** The requested year if it has Issues, else the newest; null when there are none. */
  openYear: number | null;
  issues: Array<{ key: string; label: string; variants: Record<Language, VariantState> }>;
};

export type ListIssuesDeps = { reader: IssueListReader; articleCounts: ArticleCounts };

export async function listIssues(deps: ListIssuesDeps, requestedYear?: number): Promise<IssueList> {
  const years = await deps.reader.years();
  if (years.length === 0) return { years, openYear: null, issues: [] };
  const openYear = requestedYear !== undefined && years.includes(requestedYear) ? requestedYear : years[0]!;

  const rows = await deps.reader.issuesOfYear(openYear);
  const publishedIds = rows.flatMap((r) => r.variants.filter((v) => v.publishedAt !== null).map((v) => v.id));
  const counts = publishedIds.length > 0 ? await deps.articleCounts.countPublished(publishedIds) : new Map();

  const issues = rows.map((r) => {
    const key: IssueKey = { year: r.year, low: r.numberLow, high: r.numberHigh };
    const of = (language: Language) => {
      const v = r.variants.find((x) => x.language === language);
      return variantState(v, v ? (counts.get(v.id) ?? 0) : 0);
    };
    return { key: formatIssueKey(key), label: formatIssueLabel(key), variants: { uk: of('uk'), ru: of('ru') } };
  });
  return { years, openYear, issues };
}

/** Until article-search wires its counts, every variant has 0 published articles. */
export const zeroArticleCounts: ArticleCounts = {
  async countPublished(ids) {
    return new Map(ids.map((id) => [id, 0]));
  },
};
