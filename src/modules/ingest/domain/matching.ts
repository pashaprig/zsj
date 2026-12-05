import { slugify, tagKey, type Block, type Language } from '@/modules/issues';
import { NotFoundError } from '@/shared/errors';
import type { PreviewArticle, PreviewDocument, PreviewMatch } from './preview-document';

/** An article of the variant's currently published upload, as read by the application layer. */
export type PublishedArticle = {
  id: string;
  /** 1-based paper order. */
  position: number;
  title: string;
  slug: string;
  body: Block[];
  tags: string[];
  seoTitle: string;
  seoDescription: string;
};

export type MatchConflict = { conflict: 'match_taken'; heldBy: { ref: string; title: string } };

const sameBody = (a: Block[], b: Block[]) => JSON.stringify(a) === JSON.stringify(b);

/** The match of `article` to `earlier`, with the marks computed from the article's current title and text. */
function matchOf(article: PreviewArticle, earlier: PublishedArticle, language: Language): PreviewMatch {
  return {
    articleId: earlier.id,
    title: earlier.title,
    textChanged: !sameBody(article.body, earlier.body),
    addressChanged: slugify(article.title, language) !== slugify(earlier.title, language),
  };
}

/** Gives `article` the match to `earlier`: tags and search-engine fields come from the earlier article, the marks are recomputed. */
function withMatch(article: PreviewArticle, earlier: PublishedArticle, language: Language): PreviewArticle {
  const match = matchOf(article, earlier, language);
  return { ...article, match, tags: [...earlier.tags], seoTitle: earlier.seoTitle, seoDescription: earlier.seoDescription };
}

/** Earlier articles no new article holds, in paper order. */
function removedOf(articles: PreviewArticle[], published: readonly PublishedArticle[]): PreviewDocument['removed'] {
  const held = new Set(articles.map((a) => a.match?.articleId));
  return [...published]
    .filter((p) => !held.has(p.id))
    .sort((a, b) => a.position - b.position)
    .map((p) => ({ articleId: p.id, title: p.title }));
}

/** Matches each new article to an earlier one: first by the same title (nearest place), then by place. */
export function matchToPublished(doc: PreviewDocument, published: readonly PublishedArticle[]): PreviewDocument {
  const taken = new Set<string>();
  const found = new Map<number, PublishedArticle>();
  const place = (i: number) => i + 1;

  doc.articles.forEach((article, i) => {
    if (article.excluded) return;
    const key = tagKey(article.title);
    const nearest = published
      .filter((p) => !taken.has(p.id) && tagKey(p.title) === key)
      .sort((a, b) => Math.abs(a.position - place(i)) - Math.abs(b.position - place(i)) || a.position - b.position)[0];
    if (nearest) {
      taken.add(nearest.id);
      found.set(i, nearest);
    }
  });
  doc.articles.forEach((article, i) => {
    if (article.excluded || found.has(i)) return;
    const same = published.find((p) => !taken.has(p.id) && p.position === place(i));
    if (same) {
      taken.add(same.id);
      found.set(i, same);
    }
  });

  const articles = doc.articles.map((article, i) => {
    const earlier = found.get(i);
    return earlier ? withMatch(article, earlier, doc.language) : { ...article, match: null };
  });
  return { ...doc, articles, removed: removedOf(articles, published) };
}

/** Points a new article at another earlier article (or at none); refuses one another new article already holds. */
export function setMatch(
  doc: PreviewDocument,
  ref: string,
  articleId: string | null,
  published: readonly PublishedArticle[],
): PreviewDocument | MatchConflict {
  const index = doc.articles.findIndex((a) => a.ref === ref);
  const article = doc.articles[index];
  if (!article) throw new NotFoundError(`No article ${ref} in the preview`);

  let next: PreviewArticle;
  if (articleId === null) {
    next = { ...article, match: null };
  } else {
    const earlier = published.find((p) => p.id === articleId);
    if (!earlier) throw new NotFoundError(`No published article ${articleId} to match`);
    const holder = doc.articles.find((a) => a.ref !== ref && a.match?.articleId === articleId);
    if (holder) return { conflict: 'match_taken', heldBy: { ref: holder.ref, title: holder.title } };
    next = withMatch(article, earlier, doc.language);
  }
  const articles = doc.articles.map((a, i) => (i === index ? next : a));
  return { ...doc, articles, removed: removedOf(articles, published) };
}

/**
 * Brings the derived re-upload state up to date after any correction: an excluded article holds no earlier article, the marks
 * follow the current title and text, and earlier articles nobody holds are on the removal list. Tags and fields are left alone.
 */
export function reconcileMatches(doc: PreviewDocument, published: readonly PublishedArticle[]): PreviewDocument {
  const byId = new Map(published.map((p) => [p.id, p]));
  const articles = doc.articles.map((article) => {
    if (!article.match) return article;
    const earlier = byId.get(article.match.articleId);
    if (article.excluded || !earlier) return { ...article, match: null };
    return { ...article, match: matchOf(article, earlier, doc.language) };
  });
  return { ...doc, articles, removed: removedOf(articles, published) };
}

/** What publishing will replace: all earlier articles (matched and removed) and the addresses that will redirect. */
export function replacementCounts(doc: PreviewDocument): { replaces: number; removed: number; addressesChanged: number } {
  const matched = doc.articles.filter((a) => !a.excluded && a.match !== null);
  return {
    replaces: matched.length + doc.removed.length,
    removed: doc.removed.length,
    addressesChanged: matched.filter((a) => a.match!.addressChanged).length,
  };
}
