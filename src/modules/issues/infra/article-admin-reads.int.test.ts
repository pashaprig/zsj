import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newId } from '@/shared/ids';
import { tag } from '@/shared/db/schema';
import { createTestDb } from '../../../../tests/helpers/db';
import { seedIssue } from '../../../../tests/helpers/seed-issues';
import { createArticleAdminReads } from './article-admin-reads';
import { replaceArticleSet } from './article-set-writer';

/** The Admin reads about what is published: re-upload matching, tag names, suggestions, counts (AC-13b, AC-15). */
describe('article admin reads', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let reads: ReturnType<typeof createArticleAdminReads>;
  let year = 2000;

  beforeAll(async () => {
    t = await createTestDb();
    reads = createArticleAdminReads(t.db);
  });
  afterAll(async () => {
    await t.close();
  });

  const newVariant = async (language: 'uk' | 'ru' = 'ru') =>
    (await seedIssue(t.db, { year: ++year, numbers: [1], variants: [{ language }] })).variantIds[language]!;
  const publish = (variantId: string, language: 'uk' | 'ru', items: Array<{ title: string; tags: string[] }>) =>
    t.db.transaction((tx) =>
      replaceArticleSet(tx, {
        variantId,
        language,
        articles: items.map((a) => ({
          keepId: null,
          title: a.title,
          body: [{ kind: 'paragraph' as const, text: `Текст ${a.title}` }],
          seoTitle: `SEO ${a.title}`,
          seoDescription: `Опис ${a.title}`,
          tags: a.tags,
        })),
      }),
    );

  it('publishedArticlesOf returns the variant articles in paper order with tag names and seo fields', async () => {
    const v = await newVariant();
    const other = await newVariant();
    const { articleIds } = await publish(v, 'ru', [
      { title: 'Бронхит', tags: ['Бронхит', 'Легені'] },
      { title: 'Кашель', tags: ['Кашель'] },
    ]);
    await publish(other, 'ru', [{ title: 'Чужа', tags: ['Інше'] }]);
    const got = await reads.publishedArticlesOf(v);
    expect(got).toHaveLength(2);
    expect(got.map((a) => [a.id, a.position, a.title, a.slug])).toEqual([
      [articleIds[0], 1, 'Бронхит', 'bronhit'],
      [articleIds[1], 2, 'Кашель', 'kashel'],
    ]);
    expect(got[0]!.body).toEqual([{ kind: 'paragraph', text: 'Текст Бронхит' }]);
    expect(got[0]!.seoTitle).toBe('SEO Бронхит');
    expect(got[0]!.seoDescription).toBe('Опис Бронхит');
    expect([...got[0]!.tags].sort()).toEqual(['Бронхит', 'Легені']);
    expect(got[1]!.tags).toEqual(['Кашель']);
  });

  it('publishedArticlesOf is empty for a variant with no articles', async () => {
    expect(await reads.publishedArticlesOf(await newVariant())).toEqual([]);
  });

  it('existingTagNames maps a key to the first-saved name within one language', async () => {
    const ru = await newVariant('ru');
    const uk = await newVariant('uk');
    await publish(ru, 'ru', [{ title: 'А', tags: ['Бронхит'] }]);
    await publish(uk, 'uk', [{ title: 'Б', tags: ['ГРИП'] }]);
    const got = await reads.existingTagNames('ru', ['бронхит', 'грип', 'немає']);
    expect(got).toEqual(new Map([['бронхит', 'Бронхит']]));
    expect(await reads.existingTagNames('ru', [])).toEqual(new Map());
  });

  it('tagSuggestions returns names of this language that start like the typed text and are used', async () => {
    const ru = await newVariant('ru');
    const uk = await newVariant('uk');
    await publish(ru, 'ru', [{ title: 'А', tags: ['Бронхит', 'Бронзовий вік', 'Серце'] }]);
    await publish(uk, 'uk', [{ title: 'Б', tags: ['Бронхіт укр'] }]);
    // An unused tag (no article carries it) is never suggested.
    await t.db.insert(tag).values({ id: newId(), language: 'ru', key: 'бронхоскопія', name: 'Бронхоскопія' });

    expect([...(await reads.tagSuggestions('ru', ' БРОН '))].sort()).toEqual(['Бронзовий вік', 'Бронхит']);
    expect(await reads.tagSuggestions('ru', 'сер')).toEqual(['Серце']);
    expect(await reads.tagSuggestions('ru', 'зовсім інше')).toEqual([]);
  });

  it('tagSuggestions returns at most 10 names', async () => {
    const v = await newVariant('uk');
    const tags = Array.from({ length: 12 }, (_, i) => `Ліки ${String(i + 1).padStart(2, '0')}`);
    await publish(v, 'uk', [{ title: 'Багато', tags }]);
    expect(await reads.tagSuggestions('uk', 'ліки')).toHaveLength(10);
  });

  it('countPublished counts the articles per variant, 0 for a variant with none', async () => {
    const a = await newVariant();
    const b = await newVariant();
    const c = await newVariant();
    await publish(a, 'ru', [
      { title: 'Один', tags: ['Т'] },
      { title: 'Два', tags: ['Т'] },
      { title: 'Три', tags: ['Т'] },
    ]);
    await publish(b, 'ru', [{ title: 'Один', tags: ['Т'] }]);
    expect(await reads.countPublished([a, b, c])).toEqual(
      new Map([
        [a, 3],
        [b, 1],
        [c, 0],
      ]),
    );
  });
});
