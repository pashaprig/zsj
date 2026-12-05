// Server-only public API of the `issues` module: use cases wired to the database, COVERS_DIR and sharp.
// Import from route handlers, server components, server actions and instrumentation — never from a client
// component (ADR-0004 amendment: `@/modules/<module>` is isomorphic, `@/modules/<module>/server` is not).
import type { StoredIssue, StoredVariant } from './application/admin-ports';
import type { AddVariantInput } from './application/add-variant';
import type { CreateIssueInput } from './application/create-issue';
import type { Language } from './domain/language';
import type { IssueList } from './application/list-issues';
import type { ReplaceCoverInput } from './application/replace-cover';
import type { ArticleCard, ArticlePageInput, ArticlePageResult } from './application/article-page';
import type { ArchiveYearView, ResolvedArchive } from './application/archive-year';
import type { IssuePageView } from './application/issue-page';
import type { PublicCover } from './application/public-cover';
import { getArchivePublic, getArticlePublic, getIssuesAdmin } from './infra/compose';
import type { IssueTx } from './infra/issue-store';

export type { IssueTx };

/** Create an Issue with its Language variants and Covers (flow 1, AC-01–AC-04). */
export const createIssue = (input: CreateIssueInput): Promise<StoredIssue> => getIssuesAdmin().createIssue(input);

/** Add the other Language variant (flow 4, AC-05, AC-06). */
export const addVariant = (input: AddVariantInput) => getIssuesAdmin().addVariant(input);

/** Replace a variant's Cover (flow 3, AC-08). */
export const replaceCover = (input: ReplaceCoverInput): Promise<StoredVariant> => getIssuesAdmin().replaceCover(input);

/** Delete an unpublished variant; the last one takes its Issue (flow 2, AC-09, AC-10). */
export const deleteVariant = (
  variantId: string,
  confirmed?: { issueDeleted: boolean },
): Promise<{ issueDeleted: boolean }> => getIssuesAdmin().deleteVariant(variantId, confirmed);

/** The Admin list of Issues for the open year (flow 5, AC-07). */
export const listIssues = (openYear?: number): Promise<IssueList> => getIssuesAdmin().listIssues(openYear);

/** A Cover copy of any variant for the guarded Admin Cover route; null when unknown. */
export const readAdminCover = (variantId: string, size: string) => getIssuesAdmin().readAdminCover(variantId, size);

/** The publish lock for article-search (ADR-0006): runs `fn` with the variant row locked; NotFoundError when gone. */
export const withLockedVariant = <T>(variantId: string, fn: (variant: StoredVariant, tx: IssueTx) => Promise<T>) =>
  getIssuesAdmin().withLockedVariant(variantId, fn);

/** Replaces a variant's article set inside the caller's publish transaction (AC-14, AC-15, AC-15b). */
export { replaceArticleSet } from './infra/article-set-writer';
export type {
  ArticleWriteInput,
  PublishedArticle,
  ReplaceArticleSetInput,
  ReplaceArticleSetResult,
} from './application/article-ports';

/** A variant by id (any state), for the ingest upload; null when unknown or malformed. */
export const variantById = (variantId: string) => getIssuesAdmin().variantById(variantId);

/** The variant's published articles in paper order, for re-upload matching. */
export const publishedArticlesOf = (variantId: string) => getIssuesAdmin().articleReads.publishedArticlesOf(variantId);

/** tag key -> first-saved name within one language. */
export const existingTagNames = (language: Language, keys: readonly string[]) =>
  getIssuesAdmin().articleReads.existingTagNames(language, keys);

/** At most 10 used tag names of one language that start like the typed text. */
export const tagSuggestions = (language: Language, text: string) =>
  getIssuesAdmin().articleReads.tagSuggestions(language, text);

/** Startup sweep of Cover files the database does not refer to (ADR-0002). */
export const sweepCovers = (): Promise<number> => getIssuesAdmin().sweepCovers();

/** The article page: resolve an address, read the article with its «more» and «similar» lists (AC-06–AC-09, AC-18). */
export const getArticlePage = (input: ArticlePageInput): Promise<ArticlePageResult> =>
  getArticlePublic().getArticlePage(input);

/** Search cards for article ids, in the given order; removed or unpublished articles are left out. */
export const cardsFor = (articleIds: readonly string[]): Promise<ArticleCard[]> => getArticlePublic().cardsFor(articleIds);

// ── Public archive (cover-archive) ─────────────────────────────────────────────────────────────────────

export type { ArchiveYearView, IssuePageView, PublicCover, ResolvedArchive };
export type { IssueLinkView } from './application/issue-page';
export type { IssueTileView } from './application/archive-year';

/** An archive year page (SCR-01): NotFoundError for a non-year or a year with nothing Published (AC-02–AC-04). */
export const listArchiveYear = (lang: Language, segment: string, now?: Date): Promise<ArchiveYearView> =>
  getArchivePublic().listArchiveYear(lang, segment, now);

/** The archive root: the hinted year when Published, else the newest, else empty (AC-01, AC-04, AC-09). */
export const resolveArchiveYear = (lang: Language, hint?: string, now?: Date): Promise<ResolvedArchive> =>
  getArchivePublic().resolveArchiveYear(lang, hint, now);

/** An Issue page (SCR-02): NotFoundError for a malformed key or a non-Published variant (AC-05–AC-07). */
export const getIssuePage = (lang: Language, segment: string): Promise<IssuePageView> =>
  getArchivePublic().getIssuePage(lang, segment);

/** A public Cover picture; NotFoundError when not Published or missing, not-modified on a matching ETag. */
export const getPublicCover = (lang: string, key: string, size: string, ifNoneMatch?: string): Promise<PublicCover> =>
  getArchivePublic().getPublicCover(lang, key, size, ifNoneMatch);
