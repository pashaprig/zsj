import { formatIssueKey, type StoredVariant } from '@/modules/issues';
import type { ReplaceArticleSetInput, ReplaceArticleSetResult } from '@/modules/issues/server';
import type { PassageRow, PassageSource } from '@/modules/search/server';
import { NotFoundError } from '@/shared/errors';
import type { SeoFieldError } from '../domain/corrections';
import { checkPublish, type PreviewRef } from '../domain/publish-rules';
import type { PreviewStore, VariantLookup } from './ports';

export type PublishDeps<Tx = unknown> = {
  previews: Pick<PreviewStore, 'get' | 'within'>;
  variants: VariantLookup;
  /** Cut and embed the passages; called outside any transaction. */
  buildPassages: (articles: PassageSource[]) => Promise<PassageRow[]>;
  /** Runs `fn` with the variant row locked, in one transaction; NotFoundError when the variant is gone. */
  withLockedVariant: (variantId: string, fn: (variant: StoredVariant, tx: Tx) => Promise<unknown>) => Promise<unknown>;
  replaceArticleSet: (tx: Tx, input: ReplaceArticleSetInput) => Promise<ReplaceArticleSetResult>;
  writePassages: (tx: Tx, articleIds: string[], rows: PassageRow[]) => Promise<void>;
  /** Structured event without any article text; defaults to a JSON line on stdout. */
  log?: (event: string, fields: Record<string, unknown>) => void;
};

export type PublishInput = { variantId: string; sessionId: string; version: string };

export type PublishResult =
  | { ok: true; published: number; issueKey: string }
  | { ok: false; code: 'validation_error'; untagged: PreviewRef[]; seo: SeoFieldError[] }
  | { ok: false; code: 'conflict'; reason: 'preview_changed' }
  | { ok: false; code: 'not_found' }
  | { ok: false; code: 'internal_error' };

const PREVIEW_CHANGED = { ok: false, code: 'conflict', reason: 'preview_changed' } as const;
const INTERNAL_ERROR = { ok: false, code: 'internal_error' } as const;

const defaultLog = (event: string, fields: Record<string, unknown>) =>
  console.log(JSON.stringify({ ts: new Date().toISOString(), event, ...fields }));

/**
 * Publishes this session's preview as the variant's whole article set, all or nothing (flow 2, AC-13–AC-15b, AC-20):
 * passages are built before any transaction; then, under the variant lock, articles, passages and the preview delete
 * share one transaction. Any failure leaves Readers' view and the preview as they were.
 */
export async function publishVariant<Tx>(input: PublishInput, deps: PublishDeps<Tx>): Promise<PublishResult> {
  const { variantId, sessionId, version } = input;
  const log = deps.log ?? defaultLog;
  const started = performance.now();
  const fail = (event: string, err: unknown) => {
    // Only the error's class — messages could quote article text.
    log(event, { variantId, error: err instanceof Error ? err.name : 'unknown', ms: Math.round(performance.now() - started) });
  };

  const variant = await deps.variants.variantById(variantId);
  if (!variant) return { ok: false, code: 'not_found' };

  const stored = await deps.previews.get(variantId, sessionId);
  if (!stored || stored.version !== version) return PREVIEW_CHANGED;

  const { untagged, seo } = checkPublish(stored.document);
  if (untagged.length > 0 || seo.length > 0) return { ok: false, code: 'validation_error', untagged, seo };

  const included = stored.document.articles.filter((a) => !a.excluded);
  const articles: ReplaceArticleSetInput['articles'] = included.map((a) => ({
    keepId: a.match?.articleId ?? null,
    title: a.title,
    body: a.body,
    seoTitle: a.seoTitle,
    seoDescription: a.seoDescription,
    tags: a.tags,
  }));

  // New articles have no id yet: passages are keyed by the preview ref and re-keyed to the written ids below.
  let built: PassageRow[];
  try {
    built = await deps.buildPassages(
      included.map((a) => ({ articleId: a.ref, language: variant.language, title: a.title, body: a.body })),
    );
  } catch (err) {
    fail('publish_failed_building_passages', err);
    return INTERNAL_ERROR;
  }

  try {
    const result = (await deps.withLockedVariant(variantId, async (_locked, tx): Promise<PublishResult> => {
      const preview = deps.previews.within(tx);
      const current = await preview.get(variantId, sessionId);
      if (!current || current.version !== version) return PREVIEW_CHANGED;

      const written = await deps.replaceArticleSet(tx, { variantId, language: variant.language, articles });
      const idOfRef = new Map(included.map((a, i) => [a.ref, written.articleIds[i]!]));
      await deps.writePassages(
        tx,
        written.articleIds,
        built.map((row) => ({ ...row, articleId: idOfRef.get(row.articleId)! })),
      );
      await preview.delete(variantId, sessionId);
      return { ok: true, published: written.published, issueKey: formatIssueKey(variant.key) };
    })) as PublishResult;
    if (result.ok) log('variant_published', { variantId, articles: result.published, ms: Math.round(performance.now() - started) });
    return result;
  } catch (err) {
    if (err instanceof NotFoundError) return { ok: false, code: 'not_found' };
    fail('publish_failed', err);
    return INTERNAL_ERROR;
  }
}
