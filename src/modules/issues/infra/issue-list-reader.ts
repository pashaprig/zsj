/**
 * Reads for the Admin list of Issues and the Admin Cover route (sad.md flow 5, AC-07):
 * year headings, the open year's Issues with their variants (two queries), a variant by id, the live Covers.
 */
import { desc, eq, inArray } from 'drizzle-orm';
import type { IssueListReader, IssueWithVariants } from '../application/admin-ports';
import type { Language } from '../domain/language';
import { isUuid, type IssueDb } from './issue-store';
import { issue, issueVariant } from './schema';

export function createIssueListReader(db: IssueDb): IssueListReader {
  return {
    async years() {
      const rows = await db.selectDistinct({ year: issue.year }).from(issue).orderBy(desc(issue.year));
      return rows.map((r) => r.year);
    },

    async issuesOfYear(year) {
      const issues = await db
        .select()
        .from(issue)
        .where(eq(issue.year, year))
        .orderBy(desc(issue.numberHigh));
      if (issues.length === 0) return [];
      const variants = await db
        .select()
        .from(issueVariant)
        .where(
          inArray(
            issueVariant.issueId,
            issues.map((i) => i.id),
          ),
        )
        .orderBy(issueVariant.language);
      return issues.map(
        (i): IssueWithVariants => ({
          ...i,
          variants: variants
            .filter((v) => v.issueId === i.id)
            .map((v) => ({
              id: v.id,
              language: v.language as Language,
              coverVersion: v.coverVersion,
              publishedAt: v.publishedAt,
            })),
        }),
      );
    },

    async variantById(id) {
      if (!isUuid(id)) return null;
      const [row] = await db
        .select({ v: issueVariant, i: issue })
        .from(issueVariant)
        .innerJoin(issue, eq(issue.id, issueVariant.issueId))
        .where(eq(issueVariant.id, id));
      if (!row) return null;
      return {
        id: row.v.id,
        issueId: row.v.issueId,
        language: row.v.language as Language,
        coverVersion: row.v.coverVersion,
        publishedAt: row.v.publishedAt,
        key: { year: row.i.year, low: row.i.numberLow, high: row.i.numberHigh },
      };
    },

    async liveCovers() {
      return db.select({ variantId: issueVariant.id, version: issueVariant.coverVersion }).from(issueVariant);
    },
  };
}
