/**
 * Ports of the Admin Issue use cases (sad.md §5): the Issue store (transactions with row locks), the list reader,
 * the Cover processor, the Cover store, the article counts and a clock. Infra implements them; tests use fakes.
 */
import type { CoverHeader, CoverRejection } from '../domain/cover-rules';
import type { IssueKey } from '../domain/issue-key';
import type { CoverSize, Language } from '../domain/language';

export type NewIssueRow = { id: string; year: number; numberLow: number; numberHigh: number };
export type NewVariantRow = { id: string; language: Language; coverVersion: string };

/** A Language variant as stored. `publishedAt` is written only by article-search's publish. */
export type StoredVariant = {
  id: string;
  issueId: string;
  language: Language;
  coverVersion: string;
  publishedAt: Date | null;
};

export type StoredIssue = NewIssueRow & { variants: StoredVariant[] };

/** A variant with its Issue's key — what the Admin pages and the Admin Cover route look up by id. */
export type VariantRef = StoredVariant & { key: IssueKey };

/** One live Cover version on disk. */
export type CoverRef = { variantId: string; version: string };

/** Conflict details as the contract names them (openapi ConflictError.details, api-sync-report §C). */
export type IssueConflict =
  | { reason: 'issue_exists'; holder_key: string }
  | { reason: 'language_taken'; variant_id: string }
  | { reason: 'variant_published' }
  /** What the Admin confirmed (one variant vs the whole Issue) no longer holds (review F12). */
  | { reason: 'issue_changed' };

/** What the Admin confirmed on the delete page: whether the Issue goes with this variant. */
export type DeleteConfirmed = { issueDeleted: boolean };

/**
 * Writes of the Issue aggregate. The database is the last word on identity: a held number throws
 * ConflictError issue_exists, a taken language ConflictError language_taken, a missing row NotFoundError.
 * `Tx` is the transaction handed to the publish helper (a Drizzle transaction in infra).
 */
export interface IssueStore<Tx = unknown> {
  /** The Issue that holds any of these numbers in `year`, or null. */
  findHolder(year: number, numbers: readonly number[]): Promise<IssueKey | null>;
  /** One transaction: the Issue, its held numbers, its variants. */
  createIssue(input: {
    issue: NewIssueRow;
    numbers: readonly number[];
    variants: readonly NewVariantRow[];
  }): Promise<void>;
  findIssue(key: IssueKey): Promise<StoredIssue | null>;
  addVariant(issueId: string, row: NewVariantRow): Promise<void>;
  /** Locks the variant row, sets the new version; returns the old one. */
  replaceCoverVersion(variantId: string, version: string): Promise<string>;
  /** Locks the Issue then the variant; refuses a published one; the last variant takes the Issue (AC-09, AC-10). */
  deleteVariant(
    variantId: string,
    confirmed?: DeleteConfirmed,
  ): Promise<{ issueDeleted: boolean; coverVersion: string }>;
  /** The publish lock for article-search (ADR-0006): runs `fn` while the variant row is locked. */
  withLockedVariant<T>(variantId: string, fn: (variant: StoredVariant, tx: Tx) => Promise<T>): Promise<T>;
}

export type IssueWithVariants = NewIssueRow & { variants: Omit<StoredVariant, 'issueId'>[] };

/** Reads for the list of Issues and the Admin Cover route (AC-07). */
export interface IssueListReader {
  /** Distinct years with Issues, newest first. */
  years(): Promise<number[]>;
  /** The year's Issues by higher number, newest first, with their variants. */
  issuesOfYear(year: number): Promise<IssueWithVariants[]>;
  /** null for an unknown or malformed id. */
  variantById(id: string): Promise<VariantRef | null>;
  /** Every (variant id, cover version) the database refers to — what the sweep keeps. */
  liveCovers(): Promise<CoverRef[]>;
}

export type CoverCopies = { full: Uint8Array; thumb: Uint8Array };

/** Reads a picture's header without decoding it; makes the two WebP copies, one picture at a time (ADR-0003). */
export interface CoverProcessor {
  readHeader(bytes: Uint8Array): Promise<CoverHeader | Extract<CoverRejection, 'unreadable'>>;
  process(bytes: Uint8Array): Promise<CoverCopies>;
}

/** Version-named Cover copies under COVERS_DIR (ADR-0002). Files are never overwritten in place. */
export interface CoverStore {
  write(variantId: string, version: string, copies: CoverCopies): Promise<void>;
  read(variantId: string, version: string, size: CoverSize): Promise<Uint8Array | null>;
  removeVersion(variantId: string, version: string): Promise<void>;
  removeVariant(variantId: string): Promise<void>;
  /** Removes everything not in `live`; returns how many entries went. */
  sweep(live: readonly CoverRef[]): Promise<number>;
}

/** Published article counts per variant id; article-search wires the real one (until then 0). */
export interface ArticleCounts {
  countPublished(variantIds: readonly string[]): Promise<ReadonlyMap<string, number>>;
}

export interface Clock {
  now(): Date;
}

/** One line per event — never a file name or picture metadata (sad.md §7). */
export interface IssueLog {
  event(name: string, fields?: Record<string, string | number | boolean>): void;
}
