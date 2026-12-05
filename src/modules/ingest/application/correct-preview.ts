import { tagKey, type Language } from '@/modules/issues';
import { applyCorrection, type Correction, type CorrectionError } from '../domain/corrections';
import type { PreviewDocument } from '../domain/preview-document';
import type { PreviewStore, PublishedArticles, VariantLookup } from './ports';

export type CorrectResult =
  | { ok: true; version: string }
  | { ok: false; code: 'validation_error'; version: string | null; errors: CorrectionError[] }
  | { ok: false; code: 'conflict'; reason: 'preview_changed' }
  | { ok: false; code: 'conflict'; reason: 'match_taken'; heldBy: { ref: string; title: string } }
  | { ok: false; code: 'not_found' };

export type CorrectInput = { variantId: string; sessionId: string; version: string; correction: Correction };

export type CorrectDeps = {
  previews: Pick<PreviewStore, 'get' | 'update'>;
  variants: VariantLookup;
  published: PublishedArticles;
  tags: { existingTagNames(language: Language, keys: readonly string[]): Promise<Map<string, string>> };
};

const PREVIEW_CHANGED = { ok: false, code: 'conflict', reason: 'preview_changed' } as const;

/** Applies one Admin correction to this session's preview and saves it at once, guarded by the page's version (flow 6). */
export async function correctPreview(input: CorrectInput, deps: CorrectDeps): Promise<CorrectResult> {
  const { variantId, sessionId, version, correction } = input;
  const variant = await deps.variants.variantById(variantId);
  if (!variant) return { ok: false, code: 'not_found' };

  const stored = await deps.previews.get(variantId, sessionId);
  if (!stored || stored.version !== version) return PREVIEW_CHANGED;

  const tagNames = correction.op === 'set_tags' ? await deps.tags.existingTagNames(variant.language, correction.tags.map(tagKey)) : new Map<string, string>();
  const published = correction.op === 'set_match' ? await deps.published.publishedArticlesOf(variantId) : undefined;
  const result = applyCorrection(stored.document as PreviewDocument, correction, {
    existingTagNames: [...tagNames.values()],
    published,
  });
  if (result.conflict) return { ok: false, code: 'conflict', reason: 'match_taken', heldBy: result.conflict.heldBy };

  const saved = await deps.previews.update(variantId, sessionId, version, result.doc);
  if (saved === 'stale') return PREVIEW_CHANGED;
  if (result.errors.length > 0) return { ok: false, code: 'validation_error', version: saved, errors: result.errors };
  return { ok: true, version: saved };
}
