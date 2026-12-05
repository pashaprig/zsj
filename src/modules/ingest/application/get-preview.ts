import { bodyLength, formatIssueKey, formatIssueLabel, type Block, type Language } from '@/modules/issues';
import { replacementCounts } from '../domain/matching';
import type { PreviewArticle, PreviewDocument, PreviewMatch } from '../domain/preview-document';
import { problemsOf, type PreviewProblem } from '../domain/publish-rules';
import type { PreviewStore, PublishedArticles, VariantLookup } from './ports';

export type IssueRef = { key: string; label: string };

export type PreviewArticleRow = {
  ref: string;
  title: string;
  beginning: string;
  length: number;
  tags: string[];
  fragment: boolean;
  excluded: boolean;
  match: PreviewMatch | null;
  problems: PreviewProblem[];
};

export type PreviewView = {
  variantId: string;
  version: string;
  issue: IssueRef;
  language: Language;
  replaces: number | null;
  articles: PreviewArticleRow[];
  removed: Array<{ articleId: string; title: string }>;
};

export type PreviewArticleView = {
  variantId: string;
  version: string;
  issue: IssueRef;
  language: Language;
  ref: string;
  title: string;
  body: Block[];
  excluded: boolean;
  tags: string[];
  seoTitle: string;
  seoDescription: string;
  match: PreviewMatch | null;
  matchOptions: Array<{ articleId: string; title: string; position: number; heldByRef: string | null }> | null;
};

export type PreviewReadDeps = { previews: Pick<PreviewStore, 'get'>; variants: VariantLookup; published: PublishedArticles };

const BEGINNING_MAX = 200;

const beginningOf = (body: readonly Block[]) =>
  body
    .map((b) => b.text)
    .join(' ')
    .slice(0, BEGINNING_MAX);

async function load(variantId: string, sessionId: string, deps: PreviewReadDeps) {
  const [variant, stored] = await Promise.all([deps.variants.variantById(variantId), deps.previews.get(variantId, sessionId)]);
  if (!variant || !stored) return null;
  const issue: IssueRef = { key: formatIssueKey(variant.key), label: formatIssueLabel(variant.key) };
  return { variant, issue, version: stored.version, document: stored.document as PreviewDocument };
}

const rowOf = (a: PreviewArticle): PreviewArticleRow => ({
  ref: a.ref,
  title: a.title,
  beginning: beginningOf(a.body),
  length: bodyLength(a.body),
  tags: a.tags,
  fragment: a.fragment,
  excluded: a.excluded,
  match: a.match,
  problems: problemsOf(a),
});

/** This session's preview of the variant, in paper order; null when there is none (AC-10). */
export async function getPreview(variantId: string, sessionId: string, deps: PreviewReadDeps): Promise<PreviewView | null> {
  const loaded = await load(variantId, sessionId, deps);
  if (!loaded) return null;
  const { document } = loaded;
  const replaces = replacementCounts(document).replaces;
  return {
    variantId,
    version: loaded.version,
    issue: loaded.issue,
    language: document.language,
    replaces: replaces > 0 ? replaces : null,
    articles: document.articles.map(rowOf),
    removed: document.removed,
  };
}

/** One article of this session's preview with the earlier articles it could be matched to; null for an unknown ref (AC-15). */
export async function getPreviewArticle(
  variantId: string,
  sessionId: string,
  ref: string,
  deps: PreviewReadDeps,
): Promise<PreviewArticleView | null> {
  const loaded = await load(variantId, sessionId, deps);
  const article = loaded?.document.articles.find((a) => a.ref === ref);
  if (!loaded || !article) return null;
  const published = await deps.published.publishedArticlesOf(variantId);
  const heldBy = (articleId: string) => loaded.document.articles.find((a) => a.match?.articleId === articleId)?.ref ?? null;
  return {
    variantId,
    version: loaded.version,
    issue: loaded.issue,
    language: loaded.document.language,
    ref: article.ref,
    title: article.title,
    body: article.body,
    excluded: article.excluded,
    tags: article.tags,
    seoTitle: article.seoTitle,
    seoDescription: article.seoDescription,
    match: article.match,
    matchOptions:
      published.length === 0
        ? null
        : published.map((p) => ({ articleId: p.id, title: p.title, position: p.position, heldByRef: heldBy(p.id) })),
  };
}
