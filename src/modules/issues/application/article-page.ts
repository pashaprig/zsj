import { parseBody, type Block } from '../domain/article-body';
import { formatIssueKey, formatIssueLabel, parseIssueKey, type IssueKey } from '../domain/issue-key';
import type { Language } from '../domain/language';
import { moreFromIssue, rankSimilar } from '../domain/reading-order';

export type IssueRef = { key: string; label: string };
export type ArticleLink = { title: string; slug: string; issue: IssueRef };
export type ArticleCard = {
  articleId: string;
  title: string;
  language: Language;
  slug: string;
  issue: IssueRef;
  coverVersion: string;
};

export type ArticlePageInput = { language: Language; key: string; slug: string };

export type ArticleView = {
  title: string;
  body: Block[];
  seoTitle: string;
  seoDescription: string;
  issue: IssueRef;
  coverVersion: string;
  more: ArticleLink[];
  similar: ArticleLink[];
};

export type ArticlePageResult =
  | { kind: 'not_found' }
  | { kind: 'moved'; slug: string }
  | { kind: 'page'; article: ArticleView };

/** What the address resolves to inside a Published variant of the language. */
export type ResolvedAddress =
  | { kind: 'not_found' }
  | { kind: 'moved'; slug: string }
  | {
      kind: 'page';
      article: {
        id: string;
        variantId: string;
        position: number;
        title: string;
        body: unknown;
        seoTitle: string;
        seoDescription: string;
        coverVersion: string;
      };
    };

export type SimilarRow = { title: string; slug: string; issue: IssueKey; sharedTags: number };

/** Read port over Published Language variants for the article page (implemented by infra). */
export interface ArticlePageReader {
  resolve(language: Language, key: IssueKey, slug: string): Promise<ResolvedAddress>;
  /** The variant's articles in paper order. */
  articlesOf(variantId: string): Promise<{ position: number; title: string; slug: string }[]>;
  /** Articles of other Published variants of `language` sharing a tag with the article, with the shared count. */
  similarTo(articleId: string, language: Language): Promise<SimilarRow[]>;
}

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const SLUG_MAX = 60;

const ref = (key: IssueKey): IssueRef => ({ key: formatIssueKey(key), label: formatIssueLabel(key) });

/** The article page (SCR-02): a malformed key or slug is not found before any read (AC-07, AC-18). */
export async function getArticlePage(reader: ArticlePageReader, input: ArticlePageInput): Promise<ArticlePageResult> {
  const key = parseIssueKey(input.key);
  if (!key || input.slug.length === 0 || input.slug.length > SLUG_MAX || !SLUG_RE.test(input.slug)) {
    return { kind: 'not_found' };
  }
  const resolved = await reader.resolve(input.language, key, input.slug);
  if (resolved.kind !== 'page') return resolved;

  const a = resolved.article;
  const [all, similarRows] = await Promise.all([reader.articlesOf(a.variantId), reader.similarTo(a.id, input.language)]);
  const issue = ref(key);
  const byPosition = new Map(all.map((x) => [x.position, x]));
  const more = moreFromIssue(
    all.map((x) => x.position),
    a.position,
  ).map((p) => ({ title: byPosition.get(p)!.title, slug: byPosition.get(p)!.slug, issue }));
  const similar = rankSimilar(
    similarRows.map((r) => ({ ...r, year: r.issue.year, numberHigh: r.issue.high })),
  ).map((r) => ({ title: r.title, slug: r.slug, issue: ref(r.issue) }));

  return {
    kind: 'page',
    article: {
      title: a.title,
      body: parseBody(a.body),
      seoTitle: a.seoTitle,
      seoDescription: a.seoDescription,
      issue,
      coverVersion: a.coverVersion,
      more,
      similar,
    },
  };
}
