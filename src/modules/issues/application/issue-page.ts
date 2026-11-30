import { NotFoundError } from '@/shared/errors';
import { formatIssueKey, formatIssueLabel, parseIssueKey, type IssueKey } from '../domain/issue-key';
import { coverPath, type Language } from '../domain/language';

/** Read port over Published Language variants and their articles (implemented by infra). */
export interface IssuePageReader {
  /** The Published variant of `key` in `lang` — null when missing or unpublished (indistinguishable). */
  findPublishedVariant(lang: Language, key: IssueKey): Promise<{ variantId: string } | null>;
  /** The variant's articles; `position` is the paper order. */
  articlesOf(variantId: string): Promise<{ position: number; title: string; slug: string }[]>;
  /** The neighbouring Published variants of the same language, across years. */
  neighbours(lang: Language, key: IssueKey): Promise<{ previous: IssueKey | null; next: IssueKey | null }>;
}

export type IssueLinkView = { key: string; label: string };

export type IssuePageView = {
  key: string;
  label: string;
  coverUrl: string;
  articleCount: number;
  /** In paper order; `href` is the locale-less article address. */
  articles: { title: string; href: string }[];
  previous: IssueLinkView | null;
  next: IssueLinkView | null;
  /** The archive year the «back» link leads to. */
  archiveYear: number;
};

/** One message for every miss, so an unpublished variant is indistinguishable from a missing one (AC-07). */
const NOT_FOUND = 'Issue not found';

const link = (key: IssueKey | null): IssueLinkView | null =>
  key && { key: formatIssueKey(key), label: formatIssueLabel(key) };

/** The Issue page (SCR-02). A malformed key or a non-Published variant is not found. */
export async function getIssuePage(reader: IssuePageReader, lang: Language, segment: string): Promise<IssuePageView> {
  const key = parseIssueKey(segment);
  if (!key) throw new NotFoundError(NOT_FOUND);
  const variant = await reader.findPublishedVariant(lang, key);
  if (!variant) throw new NotFoundError(NOT_FOUND);
  const [articles, { previous, next }] = await Promise.all([
    reader.articlesOf(variant.variantId),
    reader.neighbours(lang, key),
  ]);
  const keyText = formatIssueKey(key);
  return {
    key: keyText,
    label: formatIssueLabel(key),
    coverUrl: coverPath(lang, key, 'full'),
    articleCount: articles.length,
    articles: [...articles]
      .sort((a, b) => a.position - b.position)
      .map((a) => ({ title: a.title, href: `/archive/${keyText}/${a.slug}` })),
    previous: link(previous),
    next: link(next),
    archiveYear: key.year,
  };
}
