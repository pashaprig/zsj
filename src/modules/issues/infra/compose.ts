/**
 * The Admin Issue use cases bound to their infra (sad.md §5): Drizzle store and reader, the disk Cover store
 * under COVERS_DIR, the sharp processor, and the §7 events logged from these wrappers — never a file name
 * or picture metadata.
 */
import { getDb } from '@/shared/db';
import { getEnv } from '@/shared/env';
import { ValidationError } from '@/shared/errors';
import { addVariant, type AddVariantInput } from '../application/add-variant';
import type {
  ArticleCounts,
  Clock,
  CoverProcessor,
  DeleteConfirmed,
  IssueLog,
  StoredVariant,
} from '../application/admin-ports';
import { getArticlePage, type ArticlePageInput } from '../application/article-page';
import { listArchiveYear, resolveArchiveYear } from '../application/archive-year';
import { getIssuePage } from '../application/issue-page';
import { getPublicCover } from '../application/public-cover';
import type { Language } from '../domain/language';
import { createArchiveRepository } from './archive-repository';
import { createCoverFiles } from './cover-files';
import { createIssue, type CreateIssueInput } from '../application/create-issue';
import { deleteVariant } from '../application/delete-variant';
import { listIssues } from '../application/list-issues';
import { replaceCover, type ReplaceCoverInput } from '../application/replace-cover';
import { formatIssueKey } from '../domain/issue-key';
import { parseCoverSize } from '../domain/language';
import { createArticlePageReader } from './article-page-reader';
import { createArticleAdminReads } from './article-admin-reads';
import { createDiskCoverStore } from './disk-cover-store';
import { createIssueListReader } from './issue-list-reader';
import { createIssueStore, type IssueDb, type IssueTx } from './issue-store';
import { createSharpCoverProcessor } from './sharp-cover-processor';

export type IssuesAdminOptions = {
  db: IssueDb;
  coversDir: string;
  clock?: Clock;
  log?: IssueLog;
  processor?: CoverProcessor;
  articleCounts?: ArticleCounts;
};

const systemClock: Clock = { now: () => new Date() };

/** One JSON line per event on stdout (journald). */
const stdoutLog: IssueLog = {
  event: (name, fields = {}) => console.log(JSON.stringify({ ts: new Date().toISOString(), event: name, ...fields })),
};

/** Times each Cover and logs only sizes and milliseconds. */
function loggedProcessor(processor: CoverProcessor, log: IssueLog): CoverProcessor {
  return {
    readHeader: (bytes) => processor.readHeader(bytes),
    async process(bytes) {
      const started = performance.now();
      const copies = await processor.process(bytes);
      log.event('issues.cover.processed', {
        ms: Math.round(performance.now() - started),
        input_bytes: bytes.byteLength,
        full_bytes: copies.full.byteLength,
        thumb_bytes: copies.thumb.byteLength,
      });
      return copies;
    },
  };
}

function logRejectedCovers(err: unknown, log: IssueLog): void {
  if (!(err instanceof ValidationError)) return;
  const covers = (err.details?.covers ?? []) as { reason: string }[];
  for (const c of covers) log.event('issues.cover.rejected', { reason: c.reason });
}

export function createIssuesAdmin(opts: IssuesAdminOptions) {
  const log = opts.log ?? stdoutLog;
  const store = createIssueStore(opts.db);
  const reader = createIssueListReader(opts.db);
  const coverStore = createDiskCoverStore(opts.coversDir);
  const processor = loggedProcessor(opts.processor ?? createSharpCoverProcessor(), log);
  const clock = opts.clock ?? systemClock;
  const articleReads = createArticleAdminReads(opts.db);
  const articleCounts = opts.articleCounts ?? articleReads;

  async function logged<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (err) {
      logRejectedCovers(err, log);
      throw err;
    }
  }

  return {
    createIssue: (input: CreateIssueInput) =>
      logged(async () => {
        const issue = await createIssue({ store, processor, coverStore, clock }, input);
        log.event('issues.issue.created', {
          issue_key: formatIssueKey({ year: issue.year, low: issue.numberLow, high: issue.numberHigh }),
          languages: issue.variants.map((v) => v.language).join(','),
        });
        return issue;
      }),

    addVariant: (input: AddVariantInput) =>
      logged(async () => {
        const added = await addVariant({ store, processor, coverStore }, input);
        log.event('issues.variant.added', { issue_key: formatIssueKey(added.key), language: added.variant.language });
        return added;
      }),

    replaceCover: (input: ReplaceCoverInput): Promise<StoredVariant> =>
      logged(() => replaceCover({ store, reader, processor, coverStore }, input)),

    async deleteVariant(variantId: string, confirmed?: DeleteConfirmed) {
      const before = await reader.variantById(variantId);
      const result = await deleteVariant({ store, coverStore, log }, variantId, confirmed);
      if (before) {
        log.event('issues.variant.deleted', { issue_key: formatIssueKey(before.key), language: before.language });
      }
      return result;
    },

    listIssues: (openYear?: number) => listIssues({ reader, articleCounts }, openYear),

    /** A Cover copy of any variant (also unpublished) for the guarded Admin Cover route; null when unknown. */
    async readAdminCover(variantId: string, sizeText: string): Promise<{ bytes: Uint8Array; version: string } | null> {
      const size = parseCoverSize(sizeText);
      if (!size) return null;
      const variant = await reader.variantById(variantId);
      if (!variant) return null;
      const bytes = await coverStore.read(variant.id, variant.coverVersion, size);
      return bytes ? { bytes, version: variant.coverVersion } : null;
    },

    /** The publish lock for article-search (ADR-0006): no variant with this id → NotFoundError (AC-10b). */
    withLockedVariant: <T>(variantId: string, fn: (variant: StoredVariant, tx: IssueTx) => Promise<T>) =>
      store.withLockedVariant(variantId, fn),

    /** Reads about the published article set (re-upload matching, tag names and suggestions). */
    articleReads,

    /** A variant by id (any state); null when unknown or malformed. */
    variantById: (variantId: string) => reader.variantById(variantId),

    /** Startup sweep: removes every Cover file the database does not refer to (ADR-0002) — skipped when none is live. */
    async sweepCovers(): Promise<number> {
      const live = await reader.liveCovers();
      if (live.length === 0) {
        log.event('issues.cover.sweep.skipped', { reason: 'no_live_covers' });
        return 0;
      }
      const removed = await coverStore.sweep(live);
      log.event('issues.cover.sweep', { removed });
      return removed;
    },
  };
}

/** The public article reads: page, end lists and search cards. */
export function createArticlePublic(db: IssueDb) {
  const reader = createArticlePageReader(db);
  return {
    getArticlePage: (input: ArticlePageInput) => getArticlePage(reader, input),
    cardsFor: (articleIds: readonly string[]) => reader.cardsFor(articleIds),
  };
}

/** The public archive reads (cover-archive sad.md §5): year pages, the archive root, Issue pages and Covers. */
export function createArchivePublic(db: IssueDb, coversDir: string) {
  const repo = createArchiveRepository(db);
  const files = createCoverFiles(db, createDiskCoverStore(coversDir));
  return {
    listArchiveYear: (lang: Language, segment: string, now?: Date) => listArchiveYear(repo, lang, segment, now),
    resolveArchiveYear: (lang: Language, hint?: string, now?: Date) => resolveArchiveYear(repo, lang, hint, now),
    getIssuePage: (lang: Language, segment: string) => getIssuePage(repo, lang, segment),
    getPublicCover: (lang: string, key: string, size: string, ifNoneMatch?: string) =>
      getPublicCover(repo, files, lang, key, size, ifNoneMatch),
  };
}

export type IssuesAdmin = ReturnType<typeof createIssuesAdmin>;

const GLOBAL_KEY = Symbol.for('zsj.issues.admin');
type WithIssues = typeof globalThis & { [GLOBAL_KEY]?: IssuesAdmin };

/** The process-wide instance, built lazily on first use (never at import or build time). */
export function getIssuesAdmin(): IssuesAdmin {
  const g = globalThis as WithIssues;
  return (g[GLOBAL_KEY] ??= createIssuesAdmin({ db: getDb(), coversDir: getEnv().COVERS_DIR }));
}

const PUBLIC_KEY = Symbol.for('zsj.issues.articles');
type WithPublic = typeof globalThis & { [PUBLIC_KEY]?: ReturnType<typeof createArticlePublic> };

/** The process-wide public article reads, built lazily on first use. */
export function getArticlePublic() {
  const g = globalThis as WithPublic;
  return (g[PUBLIC_KEY] ??= createArticlePublic(getDb()));
}

const ARCHIVE_KEY = Symbol.for('zsj.issues.archive');
type WithArchive = typeof globalThis & { [ARCHIVE_KEY]?: ReturnType<typeof createArchivePublic> };

/** The process-wide public archive reads, built lazily on first use. */
export function getArchivePublic() {
  const g = globalThis as WithArchive;
  return (g[ARCHIVE_KEY] ??= createArchivePublic(getDb(), getEnv().COVERS_DIR));
}
