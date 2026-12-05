/** Ingest wired to its infra (sad.md §5): the Drizzle preview store, the docx reader and the issues reads. */
import { existingTagNames, publishedArticlesOf, tagSuggestions, variantById } from '@/modules/issues/server';
import { getDb } from '@/shared/db';
import { correctPreview as correct, type CorrectDeps, type CorrectInput } from '../application/correct-preview';
import { suggestTags as suggest, type SuggestDeps } from '../application/suggest-tags';
import { getPreview, getPreviewArticle, type PreviewReadDeps } from '../application/get-preview';
import { uploadVariantFile, type UploadDeps, type UploadInput } from '../application/upload-variant-file';
import { readDocx } from './docx-reader';
import { createPreviewStore } from './preview-store';

type Ingest = UploadDeps & PreviewReadDeps & CorrectDeps & SuggestDeps;

const KEY = Symbol.for('zsj.ingest');
type WithIngest = typeof globalThis & { [KEY]?: Ingest };

/** The process-wide ingest dependencies, built lazily on first use (never at import or build time). */
function getIngest(): Ingest {
  const g = globalThis as WithIngest;
  const db = getDb();
  return (g[KEY] ??= {
    previews: createPreviewStore(db),
    variants: { variantById },
    published: { publishedArticlesOf },
    tags: { existingTagNames, tagSuggestions },
    readDocx,
  });
}

export const upload = (input: UploadInput) => uploadVariantFile(input, getIngest());
export const correctPreview = (input: CorrectInput) => correct(input, getIngest());
export const suggestTags = (variantId: string, text: string) => suggest({ variantId, text }, getIngest());
export const readPreview = (variantId: string, sessionId: string) => getPreview(variantId, sessionId, getIngest());
export const readPreviewArticle = (variantId: string, sessionId: string, ref: string) =>
  getPreviewArticle(variantId, sessionId, ref, getIngest());
