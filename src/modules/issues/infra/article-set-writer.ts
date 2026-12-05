/**
 * Writes a variant's whole article set in the caller's transaction (ADR-0001, ADR-0006; AC-13b–AC-15b).
 * It opens no transaction of its own: the publish use case holds the variant lock and the `tx`.
 * Matched articles keep their ids, unmatched ones are deleted (their register rows stay, article_id NULL),
 * new ones are inserted; addresses are never deleted or reused.
 */
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { ReplaceArticleSetInput, ReplaceArticleSetResult } from '../application/article-ports';
import { slugify, withFreeSuffix } from '../domain/slug';
import { tagKey } from '../domain/tag-key';
import { newId } from '@/shared/ids';
import type { IssueTx } from './issue-store';
import { article, articleAddress, articleTag, issueVariant, tag } from './schema';

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function replaceArticleSet(tx: IssueTx, input: ReplaceArticleSetInput): Promise<ReplaceArticleSetResult> {
  const { variantId, language, articles } = input;

  const existing = await tx
    .select({ id: article.id, slug: article.slug })
    .from(article)
    .where(eq(article.variantId, variantId));
  const existingById = new Map(existing.map((e) => [e.id, e]));
  const keptIds = articles.flatMap((a) => (a.keepId && existingById.has(a.keepId) ? [a.keepId] : []));
  const keptSet = new Set(keptIds);

  // Unmatched go first; their register rows keep with article_id NULL (FK), tag links and passages cascade.
  const removed = existing.filter((e) => !keptSet.has(e.id)).map((e) => e.id);
  if (removed.length > 0) await tx.delete(article).where(inArray(article.id, removed));

  // Free every kept position (unique index is not deferrable): negate, then write the final ones.
  if (keptIds.length > 0) {
    await tx
      .update(article)
      .set({ position: sql`-${article.position}` })
      .where(and(eq(article.variantId, variantId), inArray(article.id, keptIds)));
  }

  const register = await tx
    .select({ slug: articleAddress.slug, articleId: articleAddress.articleId })
    .from(articleAddress)
    .where(eq(articleAddress.variantId, variantId));
  const taken = new Set(register.map((r) => r.slug));
  const ownAddresses = (id: string) => new Set(register.filter((r) => r.articleId === id).map((r) => r.slug));

  const articleIds: string[] = [];
  for (const [index, a] of articles.entries()) {
    const position = index + 1;
    const base = slugify(a.title, language);
    const kept = a.keepId && keptSet.has(a.keepId) ? existingById.get(a.keepId)! : null;
    const fields = { title: a.title, body: a.body, seoTitle: a.seoTitle, seoDescription: a.seoDescription, position };

    if (kept) {
      const suffixed = new RegExp(`^${escapeRegExp(base)}-\\d+$`);
      let slug: string;
      if (kept.slug === base || suffixed.test(kept.slug)) slug = kept.slug;
      else if (ownAddresses(kept.id).has(base)) slug = base;
      else {
        slug = withFreeSuffix(base, taken);
        taken.add(slug);
        await tx.insert(articleAddress).values({ variantId, slug, articleId: kept.id });
      }
      await tx.update(article).set({ ...fields, slug }).where(eq(article.id, kept.id));
      articleIds.push(kept.id);
    } else {
      const id = newId();
      const slug = withFreeSuffix(base, taken);
      taken.add(slug);
      await tx.insert(article).values({ id, variantId, slug, ...fields });
      await tx.insert(articleAddress).values({ variantId, slug, articleId: id });
      articleIds.push(id);
    }
  }

  await writeTags(tx, language, articles.map((a) => a.tags), articleIds, keptIds);

  await tx
    .update(issueVariant)
    .set({ publishedAt: new Date() })
    .where(and(eq(issueVariant.id, variantId), isNull(issueVariant.publishedAt)));

  return { articleIds, published: articleIds.length };
}

/** Find-or-create the tags by key (the first-saved name stays), then replace each article's links. */
async function writeTags(
  tx: IssueTx,
  language: ReplaceArticleSetInput['language'],
  tagsPerArticle: string[][],
  articleIds: string[],
  keptIds: string[],
): Promise<void> {
  const firstName = new Map<string, string>();
  const keysPerArticle = tagsPerArticle.map((names) => {
    const keys: string[] = [];
    for (const name of names) {
      const key = tagKey(name);
      if (key === '' || keys.includes(key)) continue;
      keys.push(key);
      if (!firstName.has(key)) firstName.set(key, name.trim().replace(/\s+/g, ' '));
    }
    return keys;
  });

  if (keptIds.length > 0) await tx.delete(articleTag).where(inArray(articleTag.articleId, keptIds));
  if (firstName.size === 0) return;

  await tx
    .insert(tag)
    .values([...firstName].map(([key, name]) => ({ id: newId(), language, key, name })))
    .onConflictDoNothing({ target: [tag.language, tag.key] });
  const rows = await tx
    .select({ id: tag.id, key: tag.key })
    .from(tag)
    .where(and(eq(tag.language, language), inArray(tag.key, [...firstName.keys()])));
  const idOf = new Map(rows.map((r) => [r.key, r.id]));

  const links = keysPerArticle.flatMap((keys, i) => keys.map((key) => ({ articleId: articleIds[i]!, tagId: idOf.get(key)! })));
  if (links.length > 0) await tx.insert(articleTag).values(links);
}
