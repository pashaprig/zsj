// Server-only public API of the `ingest` module: use cases wired to the database and the issues reads.
// Import from route handlers and server components — never from a client component (ADR-0004).
import type { PreviewArticleView, PreviewView } from './application/get-preview';
import type { UploadResult } from './application/upload-variant-file';
import { readPreview, readPreviewArticle, upload } from './infra/compose';

export type { PreviewArticleView, PreviewView, UploadResult };

/** Upload a variant's Word file into this Admin session's preview (flow 5, AC-10, AC-12, AC-15, AC-17). */
export const uploadVariantFile = (input: { variantId: string; sessionId: string; bytes: Uint8Array }): Promise<UploadResult> =>
  upload(input);

/** This session's preview of the variant; null when there is none. */
export const getPreview = (variantId: string, sessionId: string): Promise<PreviewView | null> =>
  readPreview(variantId, sessionId);

/** One article of this session's preview; null for an unknown ref. */
export const getPreviewArticle = (variantId: string, sessionId: string, ref: string): Promise<PreviewArticleView | null> =>
  readPreviewArticle(variantId, sessionId, ref);
