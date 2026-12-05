/** Ingest wired to its infra (sad.md §5): the Drizzle preview store, the docx reader and the issues reads. */
import {
  existingTagNames,
  publishedArticlesOf,
  replaceArticleSet,
  tagSuggestions,
  variantById,
  withLockedVariant,
  type IssueTx,
} from '@/modules/issues/server';
import { buildPassages, writePassages } from '@/modules/search/server';
import { getDb } from '@/shared/db';
import { checkPublish as check, type CheckPublishDeps } from '../application/check-publish';
import { correctPreview as correct, type CorrectDeps, type CorrectInput } from '../application/correct-preview';
import { publishVariant as publish, type PublishDeps, type PublishInput } from '../application/publish-variant';
import { suggestTags as suggest, type SuggestDeps } from '../application/suggest-tags';
import { getPreview, getPreviewArticle, type PreviewReadDeps } from '../application/get-preview';
import { uploadVariantFile, type UploadDeps, type UploadInput } from '../application/upload-variant-file';
import { readDocx } from './docx-reader';
import { createPreviewStore } from './preview-store';

type Ingest = UploadDeps & PreviewReadDeps & CorrectDeps & SuggestDeps & CheckPublishDeps & PublishDeps<IssueTx>;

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
    buildPassages,
    withLockedVariant,
    replaceArticleSet,
    writePassages,
  });
}

export const upload = (input: UploadInput) => uploadVariantFile(input, getIngest());
export const correctPreview = (input: CorrectInput) => correct(input, getIngest());
export const checkPublish = (variantId: string, sessionId: string) => check({ variantId, sessionId }, getIngest());
export const publishVariant = (input: PublishInput) => publish(input, getIngest());
export const suggestTags =(variantId: string, text: string) => suggest({ variantId, text }, getIngest());
export const readPreview = (variantId: string, sessionId: string) => getPreview(variantId, sessionId, getIngest());
export const readPreviewArticle = (variantId: string, sessionId: string, ref: string) =>
  getPreviewArticle(variantId, sessionId, ref, getIngest());
