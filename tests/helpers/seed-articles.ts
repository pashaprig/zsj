import { and, eq } from 'drizzle-orm';
import { article, articleAddress, articleTag, tag } from '@/shared/db/schema';
import { newId } from '@/shared/ids';
import { slugify, tagKey, type Block, type Language } from '@/modules/issues';
import type { SeedDb } from './seed-issues';

export type SeedArticle = { title?: string; tags?: string[]; body?: Block[]; slug?: string };
export type SeedArticlesInput = { variantId: string; language: Language; articles: SeedArticle[] };
export type SeededArticles = { articleIds: string[]; slugs: string[] };

/**
 * Insert a variant's articles in order (position 1 … n), their tags (find-or-create by key), one register row
 * per article (data-model.md §Test fixtures). Defaults: title «Test article N», body one paragraph,
 * seo_title = title, seo_description «Test description.». Passages are added by the search tests (T12).
 */
export async function seedArticles(db: SeedDb, input: SeedArticlesInput): Promise<SeededArticles> {
  const out: SeededArticles = { articleIds: [], slugs: [] };
  for (const [index, a] of input.articles.entries()) {
    const id = newId();
    const title = a.title ?? `Test article ${index + 1}`;
    const slug = a.slug ?? slugify(title, input.language);
    await db.insert(article).values({
      id,
      variantId: input.variantId,
      position: index + 1,
      title,
      slug,
      body: a.body ?? [{ kind: 'paragraph', text: 'Test paragraph.' }],
      seoTitle: title,
      seoDescription: 'Test description.',
    });
    await db.insert(articleAddress).values({ variantId: input.variantId, slug, articleId: id });

    for (const name of a.tags ?? []) {
      const key = tagKey(name);
      const found = await db
        .select({ id: tag.id })
        .from(tag)
        .where(and(eq(tag.language, input.language), eq(tag.key, key)));
      const tagId = found[0]?.id ?? newId();
      if (!found[0]) await db.insert(tag).values({ id: tagId, language: input.language, key, name });
      await db.insert(articleTag).values({ articleId: id, tagId }).onConflictDoNothing();
    }
    out.articleIds.push(id);
    out.slugs.push(slug);
  }
  return out;
}
