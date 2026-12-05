/**
 * Public article reads over Published variants (AC-06–AC-09, AC-15b, AC-18): address resolution through the
 * register, the end-of-article candidates and the search cards. Visibility goes through `publishedIn`.
 */
import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { ArticleCard, ArticlePageReader } from '../application/article-page';
import { formatIssueKey, formatIssueLabel } from '../domain/issue-key';
import type { Language } from '../domain/language';
import { isUuid, type IssueDb } from './issue-store';
import { publishedAnyLanguage, publishedIn } from './published-in';
import { article, articleAddress, articleTag, issue, issueVariant } from './schema';

const SIMILAR_CANDIDATES_MAX = 50;

export function createArticlePageReader(db: IssueDb): ArticlePageReader & {
  cardsFor(articleIds: readonly string[]): Promise<ArticleCard[]>;
} {
  return {
    async resolve(language, key, slug) {
      const [variant] = await db
        .select({ id: issueVariant.id, coverVersion: issueVariant.coverVersion })
        .from(issueVariant)
        .innerJoin(issue, eq(issue.id, issueVariant.issueId))
        .where(
          and(
            publishedIn(language),
            eq(issue.year, key.year),
            eq(issue.numberLow, key.low),
            eq(issue.numberHigh, key.high),
          ),
        );
      if (!variant) return { kind: 'not_found' };
      const [row] = await db
        .select({ article })
        .from(articleAddress)
        .innerJoin(article, eq(article.id, articleAddress.articleId))
        .where(and(eq(articleAddress.variantId, variant.id), eq(articleAddress.slug, slug)));
      if (!row) return { kind: 'not_found' };
      if (row.article.slug !== slug) return { kind: 'moved', slug: row.article.slug };
      const a = row.article;
      return {
        kind: 'page',
        article: {
          id: a.id,
          variantId: a.variantId,
          position: a.position,
          title: a.title,
          body: a.body,
          seoTitle: a.seoTitle,
          seoDescription: a.seoDescription,
          coverVersion: variant.coverVersion,
        },
      };
    },

    async articlesOf(variantId) {
      return db
        .select({ position: article.position, title: article.title, slug: article.slug })
        .from(article)
        .where(eq(article.variantId, variantId))
        .orderBy(asc(article.position));
    },

    async similarTo(articleId, language) {
      const mine = db.select({ tagId: articleTag.tagId }).from(articleTag).where(eq(articleTag.articleId, articleId));
      const shared = sql<number>`count(*)::int`;
      const rows = await db
        .select({
          title: article.title,
          slug: article.slug,
          year: issue.year,
          low: issue.numberLow,
          high: issue.numberHigh,
          sharedTags: shared,
        })
        .from(articleTag)
        .innerJoin(article, eq(article.id, articleTag.articleId))
        .innerJoin(issueVariant, eq(issueVariant.id, article.variantId))
        .innerJoin(issue, eq(issue.id, issueVariant.issueId))
        .where(
          and(
            publishedIn(language),
            inArray(articleTag.tagId, mine),
            ne(article.variantId, sql`(select ${article.variantId} from ${article} where ${article.id} = ${articleId})`),
          ),
        )
        .groupBy(article.id, issue.id)
        .orderBy(desc(shared), desc(issue.year), desc(issue.numberHigh))
        .limit(SIMILAR_CANDIDATES_MAX);
      return rows.map((r) => ({
        title: r.title,
        slug: r.slug,
        issue: { year: r.year, low: r.low, high: r.high },
        sharedTags: r.sharedTags,
      }));
    },

    async cardsFor(articleIds) {
      const ids = articleIds.filter(isUuid);
      if (ids.length === 0) return [];
      const rows = await db
        .select({
          articleId: article.id,
          title: article.title,
          language: issueVariant.language,
          slug: article.slug,
          year: issue.year,
          low: issue.numberLow,
          high: issue.numberHigh,
          coverVersion: issueVariant.coverVersion,
        })
        .from(article)
        .innerJoin(issueVariant, eq(issueVariant.id, article.variantId))
        .innerJoin(issue, eq(issue.id, issueVariant.issueId))
        .where(and(inArray(article.id, ids), publishedAnyLanguage()));
      const byId = new Map(
        rows.map((r) => {
          const key = { year: r.year, low: r.low, high: r.high };
          const card: ArticleCard = {
            articleId: r.articleId,
            title: r.title,
            language: r.language as Language,
            slug: r.slug,
            issue: { key: formatIssueKey(key), label: formatIssueLabel(key) },
            coverVersion: r.coverVersion,
          };
          return [r.articleId, card] as const;
        }),
      );
      return ids.flatMap((id) => byId.get(id) ?? []);
    },
  };
}
