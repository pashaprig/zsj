/** Ports of the ingest use cases (article-search, ADR-0002): the preview store and what is read from other modules. */
import type { IssueKey, Language } from '@/modules/issues';
import type { PublishedArticle } from '../domain/matching';
import type { Paragraph } from '../domain/paragraph';
import type { PreviewDocument } from '../domain/preview-document';

export type StoredPreview = { version: string; document: PreviewDocument };

/** The Admin's preview of a variant, found only by the creating session (ADR-0002). */
export interface PreviewStore {
  /** This session's preview of the variant; a preview of another session is absent. */
  get(variantId: string, sessionId: string): Promise<StoredPreview | null>;
  /** Replaces any preview of the variant (whichever session made it); returns the new version. */
  put(variantId: string, sessionId: string, document: PreviewDocument): Promise<string>;
  /** Writes the document only if `version` is still current; returns the new version, or 'stale'. */
  update(variantId: string, sessionId: string, version: string, document: PreviewDocument): Promise<string | 'stale'>;
  delete(variantId: string, sessionId: string): Promise<void>;
  /** The same reads and delete inside the caller's open transaction (the publish transaction, ADR-0001). */
  within(tx: unknown): Pick<PreviewStore, 'get' | 'delete'>;
}

export type DocxReader = (bytes: Uint8Array) => Promise<Paragraph[]>;

/** The variant as ingest needs it: its language and the Issue key; null for an unknown or malformed id. */
export interface VariantLookup {
  variantById(id: string): Promise<{ id: string; language: Language; key: IssueKey } | null>;
}

export interface PublishedArticles {
  publishedArticlesOf(variantId: string): Promise<PublishedArticle[]>;
}
