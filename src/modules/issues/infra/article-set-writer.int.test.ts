import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { article, articleAddress, articleTag, issueVariant, tag } from '@/shared/db/schema';
import { createTestDb } from '../../../../tests/helpers/db';
import { seedIssue } from '../../../../tests/helpers/seed-issues';
import type { Block } from '../domain/article-body';
import { createIssuesAdmin } from './compose';
import { createArticleAdminReads } from './article-admin-reads';
import { replaceArticleSet } from './article-set-writer';

/** replaceArticleSet in the caller's transaction (AC-14, AC-15, AC-15b, AC-13b); synthetic text only. */
describe('replaceArticleSet (article set writer)', () => {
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

  const body = (text: string): Block[] => [{ kind: 'paragraph', text }];
  type Input = {
    keepId: string | null;
    title: string;
    body: Block[];
    seoTitle: string;
    seoDescription: string;
    tags: string[];
  };
  const art = (title: string, tags: string[] = ['Тема'], keepId: string | null = null): Input => ({
    keepId,
    title,
    body: body(`Текст: ${title}`),
    seoTitle: `SEO ${title}`,
    seoDescription: `Опис ${title}`,
    tags,
  });
  const newVariant = async (language: 'uk' | 'ru' = 'ru') => {
    const seeded = await seedIssue(t.db, { year: ++year, numbers: [1], variants: [{ language }] });
    return seeded.variantIds[language]!;
  };
  const write = (variantId: string, articles: Input[], language: 'uk' | 'ru' = 'ru') =>
    t.db.transaction((tx) => replaceArticleSet(tx, { variantId, language, articles }));
  const rowsOf = (variantId: string) =>
    t.db.select().from(article).where(eq(article.variantId, variantId)).orderBy(article.position);
  const addressesOf = async (variantId: string) =>
    (await t.db.select().from(articleAddress).where(eq(articleAddress.variantId, variantId)))
      .map((r) => `${r.slug}->${r.articleId ?? 'null'}`)
      .sort();
  const publishedAtOf = async (variantId: string) =>
    (await t.db.select({ p: issueVariant.publishedAt }).from(issueVariant).where(eq(issueVariant.id, variantId)))[0]!.p;

  it('writes a first set in paper order and returns the ids and the count (AC-14)', async () => {
    const v = await newVariant();
    const result = await write(v, [art('Бронхит'), art('Кашель'), art('Ангина')]);
    const rows = await rowsOf(v);
    expect(rows.map((r) => [r.position, r.title, r.slug])).toEqual([
      [1, 'Бронхит', 'bronhit'],
      [2, 'Кашель', 'kashel'],
      [3, 'Ангина', 'angina'],
    ]);
    expect(result.articleIds).toEqual(rows.map((r) => r.id));
    expect(result.published).toBe(3);
    expect(rows[0]!.body).toEqual(body('Текст: Бронхит'));
    expect(rows[0]!.seoTitle).toBe('SEO Бронхит');
    expect(rows[0]!.seoDescription).toBe('Опис Бронхит');
    expect(await addressesOf(v)).toEqual(
      [`angina->${rows[2]!.id}`, `bronhit->${rows[0]!.id}`, `kashel->${rows[1]!.id}`].sort(),
    );
  });

  it('gives two new articles with one title their own addresses (AC-15b)', async () => {
    const v = await newVariant();
    await write(v, [art('БРОНХИТ'), art('БРОНХИТ')]);
    const rows = await rowsOf(v);
    expect(rows.map((r) => r.slug)).toEqual(['bronhit', 'bronhit-2']);
    expect(await addressesOf(v)).toEqual([`bronhit->${rows[0]!.id}`, `bronhit-2->${rows[1]!.id}`].sort());
  });

  it('sets published_at on the first publish and leaves it on a replacement', async () => {
    const v = await newVariant();
    expect(await publishedAtOf(v)).toBeNull();
    const first = await write(v, [art('Один')]);
    const stamp = await publishedAtOf(v);
    expect(stamp).toBeInstanceOf(Date);
    await new Promise((r) => setTimeout(r, 15));
    await write(v, [art('Один', ['Тема'], first.articleIds[0]!)]);
    expect((await publishedAtOf(v))!.getTime()).toBe(stamp!.getTime());
  });

  it('keeps matched ids, moves them to new positions, deletes the unmatched and adds the new (AC-15)', async () => {
    const v = await newVariant();
    const first = await write(v, [art('Альфа'), art('Бета'), art('Гамма'), art('Дельта'), art('Омега')]);
    const [alfa, beta, gamma, delta, omega] = first.articleIds as [string, string, string, string, string];

    // Омега moves 5 -> 1, Гамма 3 -> 2, Альфа 1 -> 3, a new one at 4; Бета and Дельта are unmatched.
    const second = await write(v, [
      art('Омега', ['Тема'], omega),
      art('Гамма', ['Тема'], gamma),
      art('Альфа', ['Тема'], alfa),
      art('Новинка'),
    ]);
    const rows = await rowsOf(v);
    expect(rows.map((r) => [r.position, r.title])).toEqual([
      [1, 'Омега'],
      [2, 'Гамма'],
      [3, 'Альфа'],
      [4, 'Новинка'],
    ]);
    expect(rows.slice(0, 3).map((r) => r.id)).toEqual([omega, gamma, alfa]);
    expect(rows[3]!.id).not.toBe(beta);
    expect(rows[3]!.id).not.toBe(delta);
    expect(second.articleIds).toEqual(rows.map((r) => r.id));
    expect(second.published).toBe(4);
  });

  it('writes the seo fields and tags the caller passes for a matched article, replacing the old tags', async () => {
    const v = await newVariant();
    const first = await write(v, [art('Стаття', ['Перший', 'Другий'])]);
    const id = first.articleIds[0]!;
    await write(v, [
      { ...art('Стаття', ['Другий', 'Третій'], id), seoTitle: 'Новий заголовок', seoDescription: 'Новий опис' },
    ]);
    const [row] = await rowsOf(v);
    expect(row!.id).toBe(id);
    expect(row!.seoTitle).toBe('Новий заголовок');
    expect(row!.seoDescription).toBe('Новий опис');
    const names = (await reads.publishedArticlesOf(v))[0]!.tags;
    expect([...names].sort()).toEqual(['Другий', 'Третій']);
  });

  it('adds a new address for a renamed article and keeps the old one pointing to it (AC-15)', async () => {
    const v = await newVariant();
    const first = await write(v, [art('Бронхит')]);
    const id = first.articleIds[0]!;
    await write(v, [art('Бронхит новая статья', ['Тема'], id)]);
    const [row] = await rowsOf(v);
    expect(row!.id).toBe(id);
    expect(row!.slug).toBe('bronhit-novaya-statya');
    expect(await addressesOf(v)).toEqual([`bronhit->${id}`, `bronhit-novaya-statya->${id}`].sort());
  });

  it('keeps a removed article address with no article and never gives it to a later article (AC-15b, AC-07)', async () => {
    const v = await newVariant();
    const first = await write(v, [art('Бронхит'), art('Кашель')]);
    const [bronhit, kashel] = first.articleIds as [string, string];
    await write(v, [art('Кашель', ['Тема'], kashel)]);
    expect(await addressesOf(v)).toEqual([`bronhit->null`, `kashel->${kashel}`]);
    expect((await rowsOf(v)).map((r) => r.id)).toEqual([kashel]);
    expect(bronhit).not.toBe(kashel);

    await write(v, [art('Кашель', ['Тема'], kashel), art('Бронхит')]);
    const rows = await rowsOf(v);
    expect(rows[1]!.slug).toBe('bronhit-2');
    expect(await addressesOf(v)).toEqual([`bronhit->null`, `bronhit-2->${rows[1]!.id}`, `kashel->${kashel}`].sort());
  });

  it('leaves the same title of a kept article on its own address without a new register row', async () => {
    const v = await newVariant();
    const first = await write(v, [art('Бронхит')]);
    await write(v, [art('Бронхит', ['Тема'], first.articleIds[0]!)]);
    expect(await addressesOf(v)).toEqual([`bronhit->${first.articleIds[0]}`]);
  });

  it('links a tag to the existing one of the same key and never renames it (AC-13b)', async () => {
    const v = await newVariant();
    await write(v, [art('Перша', ['Бронхит'])]);
    const w = await newVariant();
    await write(w, [art('Друга', ['  БРОНХИТ ']), art('Третя', ['бронхит'])]);
    const ru = await t.db.select().from(tag).where(eq(tag.language, 'ru'));
    expect(ru.filter((x) => x.key === 'бронхит').map((x) => x.name)).toEqual(['Бронхит']);
    const tagId = ru.find((x) => x.key === 'бронхит')!.id;
    const linked = await t.db.select().from(articleTag).where(eq(articleTag.tagId, tagId));
    expect(linked).toHaveLength(3);
  });

  it('keeps tags of one language apart from the other language', async () => {
    const ru = await newVariant('ru');
    const uk = await newVariant('uk');
    await write(ru, [art('Рубрика', ['Серце'])], 'ru');
    await write(uk, [art('Рубрика', ['серце'])], 'uk');
    const rows = (await t.db.select().from(tag)).filter((x) => x.key === 'серце');
    expect(rows.map((x) => [x.language, x.name]).sort()).toEqual([
      ['ru', 'Серце'],
      ['uk', 'серце'],
    ]);
  });

  it('leaves nothing visible when the caller throws after the writer ran', async () => {
    const v = await newVariant();
    await expect(
      t.db.transaction(async (tx) => {
        await replaceArticleSet(tx, { variantId: v, language: 'ru', articles: [art('Втрачена', ['Втрачений тег'])] });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(await rowsOf(v)).toEqual([]);
    expect(await addressesOf(v)).toEqual([]);
    expect(await publishedAtOf(v)).toBeNull();
    expect((await t.db.select().from(tag)).filter((x) => x.key === 'втрачений тег')).toEqual([]);
  });

  it('leaves the old set when a replacement throws after the writer ran', async () => {
    const v = await newVariant();
    const first = await write(v, [art('Стара'), art('Друга стара')]);
    await expect(
      t.db.transaction(async (tx) => {
        await replaceArticleSet(tx, {
          variantId: v,
          language: 'ru',
          articles: [art('Нова'), art('Стара', ['Тема'], first.articleIds[0]!)],
        });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect((await rowsOf(v)).map((r) => [r.id, r.position, r.title])).toEqual([
      [first.articleIds[0], 1, 'Стара'],
      [first.articleIds[1], 2, 'Друга стара'],
    ]);
  });

  it('lets the Admin list show the real count of a published variant (AC-14)', async () => {
    const seeded = await seedIssue(t.db, { year: 2099, numbers: [4], variants: [{ language: 'ru' }] });
    const v = seeded.variantIds.ru!;
    await write(v, [art('Одна'), art('Два')]);
    const admin = createIssuesAdmin({ db: t.db, coversDir: 'unused' });
    const list = await admin.listIssues(2099);
    expect(list.issues[0]!.variants.ru).toEqual({
      state: 'published',
      variantId: v,
      coverVersion: seeded.coverVersions.ru,
      articleCount: 2,
    });
  });
});
