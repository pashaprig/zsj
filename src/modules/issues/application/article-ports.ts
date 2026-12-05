/**
 * Ports of the published article set (article-search, ADR-0001/0006): the writer used inside the publish
 * transaction and the Admin reads about what is already published. Infra implements them.
 */
import type { Block } from '../domain/article-body';
import type { Language } from '../domain/language';

/** One article of the set to write; `keepId` is the published article it replaces (null for a new one). */
export type ArticleWriteInput = {
  keepId: string | null;
  title: string;
  body: Block[];
  seoTitle: string;
  seoDescription: string;
  tags: string[];
};

export type ReplaceArticleSetInput = {
  variantId: string;
  language: Language;
  /** In paper order. */
  articles: ArticleWriteInput[];
};

export type ReplaceArticleSetResult = { articleIds: string[]; published: number };

/** A published article as the re-upload matching and the preview need it. */
export type PublishedArticle = {
  id: string;
  position: number;
  title: string;
  slug: string;
  body: Block[];
  tags: string[];
  seoTitle: string;
  seoDescription: string;
};

export interface ArticleAdminReads {
  /** The variant's articles in paper order. */
  publishedArticlesOf(variantId: string): Promise<PublishedArticle[]>;
  /** tag key -> first-saved name, for the keys that exist in this language. */
  existingTagNames(language: Language, keys: readonly string[]): Promise<Map<string, string>>;
  /** At most 10 names of used tags of this language whose key starts like the typed text. */
  tagSuggestions(language: Language, text: string): Promise<string[]>;
  /** Article count per variant id (0 for a variant with none). */
  countPublished(variantIds: readonly string[]): Promise<Map<string, number>>;
}
