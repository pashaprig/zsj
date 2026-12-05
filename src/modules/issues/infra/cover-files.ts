/**
 * Public Cover lookup (issue-create sad.md §5, Cover lookup row; ADR-0002): (language, issue key) → the Published
 * variant's id and cover_version, then `COVERS_DIR/<variant id>/<version>-<size>.webp` through the disk store.
 * The version tag is cover_version, so a replaced Cover gets a new ETag at an unchanged address.
 */
import { and, eq } from 'drizzle-orm';
import type { CoverStore } from '../application/admin-ports';
import type { CoverFiles } from '../application/public-cover';
import type { IssueKey } from '../domain/issue-key';
import type { CoverSize, Language } from '../domain/language';
import type { IssueDb } from './issue-store';
import { publishedIn } from './published-in';
import { issue, issueVariant } from './schema';

export function createCoverFiles(db: IssueDb, coverStore: Pick<CoverStore, 'read'>): CoverFiles {
  async function live(lang: Language, key: IssueKey) {
    const [row] = await db
      .select({ id: issueVariant.id, version: issueVariant.coverVersion })
      .from(issue)
      .innerJoin(issueVariant, eq(issueVariant.issueId, issue.id))
      .where(
        and(
          eq(issue.year, key.year),
          eq(issue.numberLow, key.low),
          eq(issue.numberHigh, key.high),
          publishedIn(lang),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async function read(lang: Language, key: IssueKey, size: CoverSize) {
    const variant = await live(lang, key);
    if (!variant) return null;
    const bytes = await coverStore.read(variant.id, variant.version, size);
    return bytes ? { bytes, version: variant.version } : null;
  }

  return {
    async version(lang, key, size) {
      return (await read(lang, key, size))?.version ?? null;
    },
    async read(lang, key, size) {
      return (await read(lang, key, size))?.bytes ?? null;
    },
  };
}
