// Public API of the `issues` module — isomorphic: pure domain helpers and types only, safe to import from
// client components. Server-only use cases (database, disk, sharp) live in `./server` (ADR-0004 amendment).
export {
  FIRST_YEAR,
  compareIssues,
  formatIssueKey,
  formatIssueLabel,
  parseArchiveSegment,
  parseIssueKey,
  parseYear,
  type ArchiveSegment,
  type IssueKey,
} from './domain/issue-key';
export {
  LANGUAGES,
  coverPath,
  isLanguage,
  otherLanguage,
  parseCoverSize,
  type CoverSize,
  type Language,
} from './domain/language';

// ── Admin: Issues, Language variants and their Covers (issue-create) — types and limits only ─────────
export type { IssueConflict, StoredIssue, StoredVariant } from './application/admin-ports';
export type { AddVariantInput } from './application/add-variant';
export type { CreateIssueInput } from './application/create-issue';
export type { IssueList } from './application/list-issues';
export type { ReplaceCoverInput } from './application/replace-cover';
export type { VariantState } from './domain/variant-state';
export type { CoverReason } from './domain/cover-rules';
export type { FieldError } from './domain/issue-draft';
export { COVER_MAX_BYTES, COVER_MAX_SIDE, COVER_MIN_SIDE } from './domain/cover-rules';

// ── Articles (article-search) — pure rules ───────────────────────────────────────────────────────────
export { slugify, withFreeSuffix } from './domain/slug';
export { tagKey } from './domain/tag-key';
export { bodyLength, parseBody, type Block } from './domain/article-body';
export { moreFromIssue, rankSimilar, type SimilarCandidate } from './domain/reading-order';
export type {
  ArticleCard,
  ArticleLink,
  ArticlePageInput,
  ArticlePageResult,
  ArticleView,
  IssueRef,
} from './application/article-page';
