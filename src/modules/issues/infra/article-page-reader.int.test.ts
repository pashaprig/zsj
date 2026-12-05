import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newId } from '@/shared/ids';
import { createTestDb } from '../../../../tests/helpers/db';
import { seedArticles } from '../../../../tests/helpers/seed-articles';
import { seedIssue } from '../../../../tests/helpers/seed-issues';
import { getArticlePage } from '../application/article-page';
import { slugify } from '../domain/slug';
import { createArticlePageReader } from './article-page-reader';
import { replaceArticleSet } from './article-set-writer';

/** The article page, its end lists and the search cards over Published variants (AC-06–AC-09, AC-15b, AC-18). */
describe('article page reads', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let reader: ReturnType<typeof createArticlePageReader>;
  let year = 3000;

  const nn = (n: number) => String(n).padStart(2, '0');
  const slugsOf = (links: { slug: string }[]) => links.map((l) => l.slug);

  beforeAll(async () => {
    t = await createTestDb();
    reader = createArticlePageReader(t.db);
  });
  afterAll(async () => {
    await t.close();
  });

  /** A fresh single-number issue in its own year with one variant. */
  const freshVariant = async (language: 'uk' | 'ru', published = true) => {
    const y = ++year;
    const seeded = await seedIssue(t.db, { year: y, numbers: [3], variants: [{ language, published }] });
    return { variantId: seeded.variantIds[language]!, coverVersion: seeded.coverVersions[language]!, key: `${y}-03`, y };
  };

  describe('the AC-08 / AC-09 scenario on Issue №11, 2026', () => {
    const ru = {} as { variantId: string; ids: string[]; slugs: string[]; coverVersion: string };
    const uk = {} as { variantId: string; ids: string[]; slugs: string[] };

    beforeAll(async () => {
      const main = await seedIssue(t.db, {
        year: 2026,
        numbers: [11],
        variants: [
          { language: 'ru', published: true },
          { language: 'uk', published: true },
        ],
      });
      ru.variantId = main.variantIds.ru!;
      ru.coverVersion = main.coverVersions.ru!;
      uk.variantId = main.variantIds.uk!;

      const titles = Array.from({ length: 13 }, (_, i) => `Test article ${nn(i + 1)}`);
      const seeded = await seedArticles(t.db, {
        variantId: ru.variantId,
        language: 'ru',
        articles: titles.map((title, i) => ({
          title,
          // №5 is the article read; №6 shares its tag inside the same variant and must never be listed as similar.
          tags: i === 4 ? ['Бронхит', 'Кашель'] : i === 5 ? ['Бронхит'] : [],
          ...(i === 4 ? { body: [{ kind: 'subheading' as const, text: 'Head' }, { kind: 'paragraph' as const, text: 'Body five.' }] } : {}),
        })),
      });
      ru.ids = seeded.articleIds;
      ru.slugs = seeded.slugs;

      const other = async (y: number, numbers: number[], title: string, tags: string[], variants: { language: 'uk' | 'ru'; published: boolean }[] = [{ language: 'ru', published: true }]) => {
        const s = await seedIssue(t.db, { year: y, numbers, variants });
        await seedArticles(t.db, {
          variantId: s.variantIds[variants[0]!.language]!,
          language: variants[0]!.language,
          articles: [{ title, tags }],
        });
      };
      await other(2024, [1], 'Similar X2', ['Бронхит', 'Кашель']); // shares 2
      await other(2026, [5], 'Similar Y1', ['Бронхит']);
      await other(2025, [20], 'Similar Y2', ['кашель']); // same tag key as «Кашель»
      await other(2026, [10], 'Similar Y3', ['Бронхит']);
      await other(2026, [7, 8], 'Similar Y4', ['Бронхит']);
      await other(2023, [1], 'Similar Y5', ['Бронхит']); // sixth in rank: cut by the limit of 5
      await other(2022, [1], 'Unrelated', ['Серце']);
      await other(2026, [13], 'Hidden', ['Бронхит'], [{ language: 'ru', published: false }]); // not Published
      await other(2026, [12], 'Ukrainian other', ['Бронхит'], [{ language: 'uk', published: true }]);

      const ukSeeded = await seedArticles(t.db, {
        variantId: uk.variantId,
        language: 'uk',
        articles: [
          { title: 'Uk one', tags: ['Бронхит'] },
          { title: 'Uk two', tags: [] },
        ],
      });
      uk.ids = ukSeeded.articleIds;
      uk.slugs = ukSeeded.slugs;
    });

    it('AC-06/AC-18: a current address returns the page with the article, its issue and the cover version', async () => {
      const got = await getArticlePage(reader, { language: 'ru', key: '2026-11', slug: ru.slugs[4]! });
      expect(got.kind).toBe('page');
      if (got.kind !== 'page') return;
      expect(got.article.title).toBe('Test article 05');
      expect(got.article.body).toEqual([
        { kind: 'subheading', text: 'Head' },
        { kind: 'paragraph', text: 'Body five.' },
      ]);
      expect(got.article.seoTitle).toBe('Test article 05');
      expect(got.article.seoDescription).toBe('Test description.');
      expect(got.article.issue).toEqual({ key: '2026-11', label: '№11, 2026' });
      expect(got.article.coverVersion).toBe(ru.coverVersion);
    });

    it('AC-08: «more» lists every other article from the next one, wrapping to the start, never itself', async () => {
      const got = await getArticlePage(reader, { language: 'ru', key: '2026-11', slug: ru.slugs[4]! });
      if (got.kind !== 'page') throw new Error('expected a page');
      expect(slugsOf(got.article.more)).toEqual([
        'test-article-06', 'test-article-07', 'test-article-08', 'test-article-09', 'test-article-10',
        'test-article-11', 'test-article-12', 'test-article-13',
        'test-article-01', 'test-article-02', 'test-article-03', 'test-article-04',
      ]);
      expect(got.article.more[0]).toEqual({
        title: 'Test article 06',
        slug: 'test-article-06',
        issue: { key: '2026-11', label: '№11, 2026' },
      });
    });

    it('AC-08: the last article continues from the variant start', async () => {
      const got = await getArticlePage(reader, { language: 'ru', key: '2026-11', slug: ru.slugs[12]! });
      if (got.kind !== 'page') throw new Error('expected a page');
      expect(slugsOf(got.article.more)).toEqual(ru.slugs.slice(0, 12));
    });

    it('AC-08: «similar» is at most 5, most shared tags first, then newer issues first, other issues only', async () => {
      const got = await getArticlePage(reader, { language: 'ru', key: '2026-11', slug: ru.slugs[4]! });
      if (got.kind !== 'page') throw new Error('expected a page');
      expect(slugsOf(got.article.similar)).toEqual([
        'similar-x2', // 2 shared tags
        'similar-y3', // 1 shared: 2026 №10
        'similar-y4', // 2026 №7–8
        'similar-y1', // 2026 №5
        'similar-y2', // 2025 №20; «Similar Y5» (2023) is cut by the limit
      ]);
      expect(got.article.similar[0]!.issue).toEqual({ key: '2024-01', label: '№1, 2024' });
      expect(got.article.similar[2]!.issue).toEqual({ key: '2026-07-08', label: '№7–8, 2026' });
    });

    it('AC-08: an article sharing no tag has an empty «similar»', async () => {
      const got = await getArticlePage(reader, { language: 'ru', key: '2026-11', slug: ru.slugs[0]! });
      if (got.kind !== 'page') throw new Error('expected a page');
      expect(got.article.similar).toEqual([]);
    });

    it('AC-09: a Ukrainian article lists only Ukrainian articles and never itself', async () => {
      const got = await getArticlePage(reader, { language: 'uk', key: '2026-11', slug: uk.slugs[0]! });
      if (got.kind !== 'page') throw new Error('expected a page');
      expect(slugsOf(got.article.more)).toEqual(['uk-two']);
      expect(slugsOf(got.article.similar)).toEqual(['ukrainian-other']);
    });

    it('AC-18: a Russian address on the Ukrainian locale is not found, and vice versa', async () => {
      expect(await getArticlePage(reader, { language: 'uk', key: '2026-11', slug: ru.slugs[4]! })).toEqual({ kind: 'not_found' });
      expect(await getArticlePage(reader, { language: 'ru', key: '2026-11', slug: uk.slugs[0]! })).toEqual({ kind: 'not_found' });
    });

    it('an unknown slug in a Published variant is not found', async () => {
      expect(await getArticlePage(reader, { language: 'ru', key: '2026-11', slug: 'no-such-article' })).toEqual({ kind: 'not_found' });
    });

    it('an issue that does not exist or has no variant of the language is not found', async () => {
      expect(await getArticlePage(reader, { language: 'ru', key: '2026-09', slug: ru.slugs[4]! })).toEqual({ kind: 'not_found' });
    });
  });

  describe('malformed addresses never reach the reader', () => {
    const untouched = new Proxy({}, { get: () => { throw new Error('reader was queried'); } }) as typeof reader;

    it.each([
      ['2026-1', 'bronhit'],
      ['2026-11-', 'bronhit'],
      ['26-11', 'bronhit'],
      ['2026-11', 'Bronhit'],
      ['2026-11', 'bron_hit'],
      ['2026-11', '-bronhit'],
      ['2026-11', 'a--b'],
      ['2026-11', ''],
      ['2026-11', 'a'.repeat(61)],
    ])('key %j slug %j is not found', async (key, slug) => {
      expect(await getArticlePage(untouched, { language: 'ru', key, slug })).toEqual({ kind: 'not_found' });
    });
  });

  it('AC-07: a variant that is not Published is not found for every slug', async () => {
    const v = await freshVariant('ru', false);
    const { slugs } = await seedArticles(t.db, { variantId: v.variantId, language: 'ru', articles: [{}, {}] });
    for (const slug of slugs) {
      expect(await getArticlePage(reader, { language: 'ru', key: v.key, slug })).toEqual({ kind: 'not_found' });
    }
  });

  describe('AC-15b: the register outlives renames and removals', () => {
    const publish = (variantId: string, articles: { keepId: string | null; title: string }[]) =>
      t.db.transaction((tx) =>
        replaceArticleSet(tx, {
          variantId,
          language: 'ru',
          articles: articles.map((a) => ({
            keepId: a.keepId,
            title: a.title,
            body: [{ kind: 'paragraph' as const, text: `Текст ${a.title}` }],
            seoTitle: a.title,
            seoDescription: 'Опис',
            tags: [],
          })),
        }),
      );

    it('a renamed article: the old address moves to the current one, the current one is the page', async () => {
      const v = await freshVariant('ru', false);
      const first = await publish(v.variantId, [{ keepId: null, title: 'Старий заголовок' }]);
      await publish(v.variantId, [{ keepId: first.articleIds[0]!, title: 'Новий заголовок' }]);
      const oldSlug = slugify('Старий заголовок', 'ru');
      const newSlug = slugify('Новий заголовок', 'ru');
      expect(oldSlug).not.toBe(newSlug);

      expect(await getArticlePage(reader, { language: 'ru', key: v.key, slug: oldSlug })).toEqual({ kind: 'moved', slug: newSlug });
      const page = await getArticlePage(reader, { language: 'ru', key: v.key, slug: newSlug });
      expect(page.kind).toBe('page');
      if (page.kind === 'page') expect(page.article.title).toBe('Новий заголовок');
    });

    it('a removed article stays not found, and a later article with its title gets another address', async () => {
      const v = await freshVariant('ru', false);
      const first = await publish(v.variantId, [
        { keepId: null, title: 'Перша' },
        { keepId: null, title: 'Друга' },
      ]);
      await publish(v.variantId, [{ keepId: first.articleIds[0]!, title: 'Перша' }]);
      const removed = slugify('Друга', 'ru');
      expect(await getArticlePage(reader, { language: 'ru', key: v.key, slug: removed })).toEqual({ kind: 'not_found' });

      await publish(v.variantId, [
        { keepId: first.articleIds[0]!, title: 'Перша' },
        { keepId: null, title: 'Друга' },
      ]);
      expect(await getArticlePage(reader, { language: 'ru', key: v.key, slug: removed })).toEqual({ kind: 'not_found' });
      const reborn = await getArticlePage(reader, { language: 'ru', key: v.key, slug: `${removed}-2` });
      expect(reborn.kind).toBe('page');
    });
  });

  describe('cardsFor', () => {
    it('returns cards in the given order with language, issue and cover version', async () => {
      const ru = await freshVariant('ru');
      const uk = await freshVariant('uk');
      const a = await seedArticles(t.db, { variantId: ru.variantId, language: 'ru', articles: [{ title: 'Card one' }, { title: 'Card two' }] });
      const b = await seedArticles(t.db, { variantId: uk.variantId, language: 'uk', articles: [{ title: 'Card three' }] });

      const order = [b.articleIds[0]!, a.articleIds[1]!, a.articleIds[0]!];
      const cards = await reader.cardsFor(order);
      expect(cards).toEqual([
        { articleId: b.articleIds[0], title: 'Card three', language: 'uk', slug: 'card-three', issue: { key: uk.key, label: `№3, ${uk.y}` }, coverVersion: uk.coverVersion },
        { articleId: a.articleIds[1], title: 'Card two', language: 'ru', slug: 'card-two', issue: { key: ru.key, label: `№3, ${ru.y}` }, coverVersion: ru.coverVersion },
        { articleId: a.articleIds[0], title: 'Card one', language: 'ru', slug: 'card-one', issue: { key: ru.key, label: `№3, ${ru.y}` }, coverVersion: ru.coverVersion },
      ]);
    });

    it('leaves out removed ids and articles of variants that are not Published', async () => {
      const live = await freshVariant('ru');
      const draft = await freshVariant('ru', false);
      const a = await seedArticles(t.db, { variantId: live.variantId, language: 'ru', articles: [{ title: 'Visible' }] });
      const hidden = await seedArticles(t.db, { variantId: draft.variantId, language: 'ru', articles: [{ title: 'Preview only' }] });

      const cards = await reader.cardsFor([hidden.articleIds[0]!, newId(), a.articleIds[0]!]);
      expect(cards.map((c) => c.title)).toEqual(['Visible']);
    });

    it('returns nothing for no ids', async () => {
      expect(await reader.cardsFor([])).toEqual([]);
    });
  });
});
