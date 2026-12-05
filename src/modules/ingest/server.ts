// Server-only public API of the `ingest` module: use cases wired to the database and the issues reads.
// Import from route handlers and server components — never from a client component (ADR-0004).
import type { PublishCheck } from './application/check-publish';
import type { CorrectInput, CorrectResult } from './application/correct-preview';
import type { PreviewArticleView, PreviewView } from './application/get-preview';
import type { PublishInput, PublishResult } from './application/publish-variant';
import type { UploadResult } from './application/upload-variant-file';
import {
  checkPublish as check,
  correctPreview as correct,
  publishVariant as publish,
  readPreview,
  readPreviewArticle,
  suggestTags as suggest,
  upload,
} from './infra/compose';

export type { CorrectInput, CorrectResult, PreviewArticleView, PreviewView, PublishCheck, PublishInput, PublishResult, UploadResult };

/** What publishing this session's preview would do, or what blocks it (AC-13, AC-15, AC-20). */
export const checkPublish = (variantId: string, sessionId: string): Promise<PublishCheck> => check(variantId, sessionId);

/** Publish this session's preview as the variant's whole article set, all or nothing (flow 2, AC-14, AC-15, AC-15b). */
export const publishVariant = (input: PublishInput): Promise<PublishResult> => publish(input);

/** Apply one correction to this session's preview, guarded by the page's version (flow 6, AC-11, AC-13b, AC-15, AC-19, AC-20). */
export const correctPreview = (input: CorrectInput): Promise<CorrectResult> => correct(input);

/** Tags already used in the variant's language that match the typed text (AC-13b). */
export const suggestTags = (variantId: string, text: string): Promise<string[]> => suggest(variantId, text);

/** Upload a variant's Word file into this Admin session's preview (flow 5, AC-10, AC-12, AC-15, AC-17). */
export const uploadVariantFile = (input: { variantId: string; sessionId: string; bytes: Uint8Array }): Promise<UploadResult> =>
  upload(input);

/** This session's preview of the variant; null when there is none. */
export const getPreview = (variantId: string, sessionId: string): Promise<PreviewView | null> =>
  readPreview(variantId, sessionId);

/** One article of this session's preview; null for an unknown ref. */
export const getPreviewArticle = (variantId: string, sessionId: string, ref: string): Promise<PreviewArticleView | null> =>
  readPreviewArticle(variantId, sessionId, ref);
