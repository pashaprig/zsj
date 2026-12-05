import { and, eq } from 'drizzle-orm';
import { article, articleAddress, articleTag, passage, tag } from '@/shared/db/schema';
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

export type SeedPassage = { articleId: string; language: Language; content: string; embedding: number[] };

/** Insert passages with explicit embeddings (model «fake-embedder»); build vectors with `vectorAt`. */
export async function seedPassages(db: SeedDb, rows: SeedPassage[]): Promise<void> {
  if (rows.length === 0) return;
  await db.insert(passage).values(rows.map((r) => ({ id: newId(), model: 'fake-embedder', ...r })));
}

/**
 * A unit vector whose cosine similarity to the unit vector `q` is exactly `similarity` (±1e-6):
 * s·q + sqrt(1−s²)·o, where o is a unit vector orthogonal to q. `variant` picks different
 * orthogonal directions so several passages can share one similarity yet differ.
 */
export function vectorAt(q: number[], similarity: number, variant = 0): number[] {
  const seed: number[] = q.map((_, i) => (i === variant % q.length ? 1 : 0));
  const dot = seed.reduce((s, v, i) => s + v * q[i]!, 0);
  const ortho = seed.map((v, i) => v - dot * q[i]!);
  const norm = Math.hypot(...ortho) || 1;
  const k = Math.sqrt(Math.max(0, 1 - similarity * similarity));
  return q.map((v, i) => similarity * v + (k * ortho[i]!) / norm);
}
