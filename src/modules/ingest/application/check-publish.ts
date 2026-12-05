import type { SeoFieldError } from '../domain/corrections';
import { replacementCounts } from '../domain/matching';
import { checkPublish as publishProblems, type PreviewRef } from '../domain/publish-rules';
import type { PreviewStore, PublishedArticles } from './ports';

export type PublishCheck =
  | { kind: 'no_preview' }
  | { kind: 'blocked'; untagged: PreviewRef[]; seo: SeoFieldError[] }
  | { kind: 'ready'; version: string; articles: number; replaces: null }
  | { kind: 'ready'; version: string; articles: number; replaces: number; removed: number; addressesChanged: number };

export type CheckPublishDeps = {
  previews: Pick<PreviewStore, 'get'>;
  published: PublishedArticles;
};

/** What publishing this session's preview would do, or what still blocks it (AC-13, AC-15, AC-20). */
export async function checkPublish(
  input: { variantId: string; sessionId: string },
  deps: CheckPublishDeps,
): Promise<PublishCheck> {
  const stored = await deps.previews.get(input.variantId, input.sessionId);
  if (!stored) return { kind: 'no_preview' };

  const { untagged, seo } = publishProblems(stored.document);
  if (untagged.length > 0 || seo.length > 0) return { kind: 'blocked', untagged, seo };

  const articles = stored.document.articles.filter((a) => !a.excluded).length;
  const published = await deps.published.publishedArticlesOf(input.variantId);
  if (published.length === 0) return { kind: 'ready', version: stored.version, articles, replaces: null };
  return { kind: 'ready', version: stored.version, articles, ...replacementCounts(stored.document) };
}
