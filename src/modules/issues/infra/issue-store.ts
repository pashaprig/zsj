/**
 * The Issue aggregate's writes on Drizzle (data-model.md access patterns, ADR-0006).
 * The database is the last word on identity: unique violations become ConflictError, a missing row
 * NotFoundError; any other database error is rethrown as is (never shown to the Admin).
 */
import { and, count, eq, inArray } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { ConflictError, NotFoundError } from '@/shared/errors';
import type { IssueConflict, IssueStore, StoredVariant } from '../application/admin-ports';
import { canDelete, deletesIssue } from '../domain/delete-rule';
import { formatIssueKey, type IssueKey } from '../domain/issue-key';
import type { Language } from '../domain/language';
import { issue, issueNumber, issueVariant } from './schema';

/** Any Drizzle PostgreSQL client — node-postgres in the app, PGlite in tests. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type IssueDb = PgDatabase<PgQueryResultHKT, any>;
/** The transaction handed to the publish helper (article-search writes its articles through it). */
export type IssueTx = Parameters<Parameters<IssueDb['transaction']>[0]>[0];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID_RE.test(value);

/** The SQLSTATE of a PostgreSQL error, also when Drizzle wraps it in `cause`. */
function sqlState(err: unknown): string | undefined {
  for (let e = err; e && typeof e === 'object'; e = (e as { cause?: unknown }).cause) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
  }
  return undefined;
}
const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

const conflict = (message: string, details: IssueConflict) => new ConflictError(message, details);
const variantGone = () => new NotFoundError('The variant no longer exists');

const variantColumns = {
  id: issueVariant.id,
  issueId: issueVariant.issueId,
  language: issueVariant.language,
  coverVersion: issueVariant.coverVersion,
  publishedAt: issueVariant.publishedAt,
};
type VariantRow = { id: string; issueId: string; language: string; coverVersion: string; publishedAt: Date | null };
const toVariant = (row: VariantRow): StoredVariant => ({ ...row, language: row.language as Language });

export function createIssueStore(db: IssueDb): IssueStore<IssueTx> {
  async function findHolder(year: number, numbers: readonly number[]): Promise<IssueKey | null> {
    const [row] = await db
      .select({ year: issue.year, low: issue.numberLow, high: issue.numberHigh })
      .from(issueNumber)
      .innerJoin(issue, eq(issue.id, issueNumber.issueId))
      .where(and(eq(issueNumber.year, year), inArray(issueNumber.number, [...numbers])))
      .limit(1);
    return row ?? null;
  }

  /** Locks the variant row by id inside `tx`; null when it does not exist. */
  async function lockVariant(tx: IssueTx, variantId: string): Promise<StoredVariant | null> {
    const [row] = await tx
      .select(variantColumns)
      .from(issueVariant)
      .where(eq(issueVariant.id, variantId))
      .for('update');
    return row ? toVariant(row) : null;
  }

  return {
    findHolder,

    async createIssue({ issue: row, numbers, variants }) {
      try {
        await db.transaction(async (tx) => {
          await tx.insert(issue).values(row);
          await tx.insert(issueNumber).values(numbers.map((number) => ({ year: row.year, number, issueId: row.id })));
          if (variants.length > 0) {
            await tx.insert(issueVariant).values(variants.map((v) => ({ ...v, issueId: row.id })));
          }
        });
      } catch (err) {
        if (sqlState(err) !== UNIQUE_VIOLATION) throw err;
        // A double send or a resend won the race: answered like the pre-check (AC-04).
        const holder = await findHolder(row.year, [...numbers, row.numberHigh]);
        if (!holder) throw err;
        throw conflict('This Issue already exists', { reason: 'issue_exists', holder_key: formatIssueKey(holder) });
      }
    },

    async findIssue(key) {
      const [row] = await db
        .select()
        .from(issue)
        .where(and(eq(issue.year, key.year), eq(issue.numberHigh, key.high), eq(issue.numberLow, key.low)));
      if (!row) return null;
      const variants = await db.select(variantColumns).from(issueVariant).where(eq(issueVariant.issueId, row.id));
      return { ...row, variants: variants.map(toVariant) };
    },

    async addVariant(issueId, v) {
      try {
        await db.insert(issueVariant).values({ ...v, issueId });
      } catch (err) {
        const state = sqlState(err);
        if (state === FOREIGN_KEY_VIOLATION) throw new NotFoundError('The Issue no longer exists');
        if (state !== UNIQUE_VIOLATION) throw err;
        const [taken] = await db
          .select({ id: issueVariant.id })
          .from(issueVariant)
          .where(and(eq(issueVariant.issueId, issueId), eq(issueVariant.language, v.language)));
        if (!taken) throw err;
        throw conflict('This language already has a variant', { reason: 'language_taken', variant_id: taken.id });
      }
    },

    async replaceCoverVersion(variantId, version) {
      if (!isUuid(variantId)) throw variantGone();
      return db.transaction(async (tx) => {
        const current = await lockVariant(tx, variantId);
        if (!current) throw variantGone();
        await tx.update(issueVariant).set({ coverVersion: version }).where(eq(issueVariant.id, variantId));
        return current.coverVersion;
      });
    },

    async deleteVariant(variantId, confirmed) {
      if (!isUuid(variantId)) throw variantGone();
      return db.transaction(async (tx) => {
        const [found] = await tx
          .select({ issueId: issueVariant.issueId })
          .from(issueVariant)
          .where(eq(issueVariant.id, variantId));
        if (!found) throw variantGone();
        // Issue row first, then the variant: two tabs deleting both variants cannot leave an empty Issue.
        await tx.select({ id: issue.id }).from(issue).where(eq(issue.id, found.issueId)).for('update');
        const v = await lockVariant(tx, variantId);
        if (!v) throw variantGone();
        if (!canDelete(v)) {
          throw conflict('A published variant cannot be deleted', { reason: 'variant_published' });
        }
        if (confirmed) {
          // The Issue row is locked, so no variant can come or go between this count and the delete.
          const [all] = await tx.select({ n: count() }).from(issueVariant).where(eq(issueVariant.issueId, v.issueId));
          if (deletesIssue(all!.n - 1) !== confirmed.issueDeleted) {
            throw conflict('The Issue changed meanwhile', { reason: 'issue_changed' });
          }
        }
        await tx.delete(issueVariant).where(eq(issueVariant.id, variantId));
        const [left] = await tx
          .select({ n: count() })
          .from(issueVariant)
          .where(eq(issueVariant.issueId, v.issueId));
        const issueDeleted = deletesIssue(left!.n);
        if (issueDeleted) await tx.delete(issue).where(eq(issue.id, v.issueId)); // held numbers cascade
        return { issueDeleted, coverVersion: v.coverVersion };
      });
    },

    async withLockedVariant(variantId, fn) {
      if (!isUuid(variantId)) throw variantGone();
      return db.transaction(async (tx) => {
        const v = await lockVariant(tx, variantId);
        if (!v) throw variantGone();
        return fn(v, tx);
      });
    },
  };
}
