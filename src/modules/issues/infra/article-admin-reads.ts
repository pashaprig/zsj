/**
 * The Admin reads about what is published (AC-13b, AC-15): the variant's articles with tag names for re-upload
 * matching, existing tag names by key, tag suggestions and article counts.
 */
import { and, asc, count, eq, inArray, like, sql } from 'drizzle-orm';
import type { ArticleAdminReads } from '../application/article-ports';
import { parseBody } from '../domain/article-body';
import { tagKey } from '../domain/tag-key';
import { isUuid, type IssueDb } from './issue-store';
import { article, articleTag, tag } from './schema';

const SUGGESTIONS_MAX = 10;

export function createArticleAdminReads(db: IssueDb): ArticleAdminReads {
  return {
    async publishedArticlesOf(variantId) {
      if (!isUuid(variantId)) return [];
      const rows = await db.select().from(article).where(eq(article.variantId, variantId)).orderBy(asc(article.position));
      if (rows.length === 0) return [];
      const links = await db
        .select({ articleId: articleTag.articleId, name: tag.name })
        .from(articleTag)
        .innerJoin(tag, eq(tag.id, articleTag.tagId))
        .where(
          inArray(
            articleTag.articleId,
            rows.map((r) => r.id),
          ),
        )
        .orderBy(asc(tag.name));
      const namesOf = new Map<string, string[]>();
      for (const l of links) namesOf.set(l.articleId, [...(namesOf.get(l.articleId) ?? []), l.name]);
      return rows.map((r) => ({
        id: r.id,
        position: r.position,
        title: r.title,
        slug: r.slug,
        body: parseBody(r.body),
        tags: namesOf.get(r.id) ?? [],
        seoTitle: r.seoTitle,
        seoDescription: r.seoDescription,
      }));
    },

    async existingTagNames(language, keys) {
      if (keys.length === 0) return new Map();
      const rows = await db
        .select({ key: tag.key, name: tag.name })
        .from(tag)
        .where(and(eq(tag.language, language), inArray(tag.key, [...keys])));
      return new Map(rows.map((r) => [r.key, r.name]));
    },

    async tagSuggestions(language, text) {
      const key = tagKey(text);
      if (key === '') return [];
      const escaped = key.replace(/[\\%_]/g, (c) => `\\${c}`);
      const rows = await db
        .select({ name: tag.name })
        .from(tag)
        .where(
          and(
            eq(tag.language, language),
            like(tag.key, `${escaped}%`),
            sql`exists (select 1 from ${articleTag} where ${articleTag.tagId} = ${tag.id})`,
          ),
        )
        .orderBy(asc(tag.key))
        .limit(SUGGESTIONS_MAX);
      return rows.map((r) => r.name);
    },

    async countPublished(variantIds) {
      const result = new Map<string, number>(variantIds.map((id) => [id, 0]));
      const valid = variantIds.filter(isUuid);
      if (valid.length === 0) return result;
      const rows = await db
        .select({ variantId: article.variantId, n: count() })
        .from(article)
        .where(inArray(article.variantId, valid))
        .groupBy(article.variantId);
      for (const r of rows) result.set(r.variantId, Number(r.n));
      return result;
    },
  };
}
