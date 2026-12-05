import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { article, passage, searchMonth } from '@/shared/db/schema';
import { createTestDb } from '../../../../tests/helpers/db';
import { seedArticles } from '../../../../tests/helpers/seed-articles';
import { seedIssue } from '../../../../tests/helpers/seed-issues';
import { createMonthlyCount } from './monthly-count';
import { createPassageStore } from './passage-store';

const DIM = 512;
/** A unit vector in the first two dimensions: similarity to e0 = a / hypot(a, b). */
const vec = (a: number, b: number): number[] => {
  const n = Math.hypot(a, b);
  const v = new Array<number>(DIM).fill(0);
  v[0] = a / n;
  v[1] = b / n;
  return v;
};
const E0 = vec(1, 0);

/** Passage storage and nearest-passage reads (AC-03), the monthly count (AC-03). */
describe('search store', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let store: ReturnType<typeof createPassageStore>;
  let year = 3100;

  beforeAll(async () => {
    t = await createTestDb();
    store = createPassageStore(t.db);
  });
  afterAll(async () => {
    await t.close();
  });

  const variant = async (language: 'uk' | 'ru') => {
    const s = await seedIssue(t.db, {
      year: ++year,
      numbers: [1],
      variants: [{ language, published: true }],
    });
    return s.variantIds[language]!;
  };
  const row = (articleId: string, language: 'uk' | 'ru', content: string, embedding: number[]) => ({
    articleId,
    language,
    content,
    embedding,
    model: 'fake-embedder',
  });
  const write = (articleIds: string[], rows: ReturnType<typeof row>[]) =>
    t.db.transaction((tx) => store.replace(tx, articleIds, rows));

  describe('passages', () => {
    it('returns the best passage per article of one language, closest first, with its similarity', async () => {
      const ukV = await variant('uk');
      const ruV = await variant('ru');
      const uk = await seedArticles(t.db, { variantId: ukV, language: 'uk', articles: [{}, {}] });
      const ru = await seedArticles(t.db, { variantId: ruV, language: 'ru', articles: [{}] });
      const [a, b] = uk.articleIds as [string, string];
      const [c] = ru.articleIds as [string];

      await write(
        [a, b],
        [
          row(a, 'uk', 'a-worse', vec(0, 1)),
          row(a, 'uk', 'a-best', vec(1, 0)),
          row(b, 'uk', 'b-worse', vec(1, 3)),
          row(b, 'uk', 'b-best', vec(1, 1)),
        ],
      );
      await write([c], [row(c, 'ru', 'c-ru', vec(1, 0))]);

      const hits = await store.nearest('uk', E0, 50);
      const mine = hits.filter((h) => h.articleId === a || h.articleId === b);
      expect(mine.map((h) => [h.articleId, h.content])).toEqual([
        [a, 'a-best'],
        [b, 'b-best'],
      ]);
      expect(mine[0]!.similarity).toBeCloseTo(1, 4);
      expect(mine[1]!.similarity).toBeCloseTo(Math.SQRT1_2, 4);
      // one language only
      expect(hits.some((h) => h.articleId === c)).toBe(false);
      expect((await store.nearest('ru', E0, 50)).some((h) => h.articleId === c)).toBe(true);
    });

    it('returns at most `limit` articles', async () => {
      const v = await variant('uk');
      const s = await seedArticles(t.db, { variantId: v, language: 'uk', articles: [{}, {}] });
      const [a, b] = s.articleIds as [string, string];
      await write([a, b], [row(a, 'uk', 'lim-a', vec(1, 0)), row(b, 'uk', 'lim-b', vec(1, 1))]);
      expect(await store.nearest('uk', E0, 1)).toHaveLength(1);
    });

    it("replaces a variant's passages: old ones of those articles go, other articles keep theirs", async () => {
      const v = await variant('uk');
      const s = await seedArticles(t.db, { variantId: v, language: 'uk', articles: [{}, {}] });
      const [a, b] = s.articleIds as [string, string];
      await write([a, b], [row(a, 'uk', 'old-a', vec(1, 0)), row(b, 'uk', 'old-b', vec(1, 0))]);

      await write([a], [row(a, 'uk', 'new-a', vec(1, 0))]);

      const contents = async (id: string) =>
        (await t.db.select({ c: passage.content }).from(passage).where(eq(passage.articleId, id))).map(
          (r) => r.c,
        );
      expect(await contents(a)).toEqual(['new-a']);
      expect(await contents(b)).toEqual(['old-b']);
    });

    it('stores the model and a 512-dimension vector', async () => {
      const v = await variant('uk');
      const s = await seedArticles(t.db, { variantId: v, language: 'uk', articles: [{}] });
      const [a] = s.articleIds as [string];
      await write([a], [row(a, 'uk', 'stored', vec(1, 1))]);
      const [r] = await t.db.select().from(passage).where(eq(passage.articleId, a));
      expect(r!.model).toBe('fake-embedder');
      expect(r!.embedding).toHaveLength(DIM);
    });

    it('rolls back with the transaction: a failure after replace leaves the old passages', async () => {
      const v = await variant('uk');
      const s = await seedArticles(t.db, { variantId: v, language: 'uk', articles: [{}] });
      const [a] = s.articleIds as [string];
      await write([a], [row(a, 'uk', 'kept', vec(1, 0))]);

      await expect(
        t.db.transaction(async (tx) => {
          await store.replace(tx, [a], [row(a, 'uk', 'lost', vec(1, 0))]);
          throw new Error('publish failed');
        }),
      ).rejects.toThrow('publish failed');

      const rows = await t.db.select({ c: passage.content }).from(passage).where(eq(passage.articleId, a));
      expect(rows.map((r) => r.c)).toEqual(['kept']);
    });

    it('drops the passages of a deleted article from nearest', async () => {
      const v = await variant('uk');
      const s = await seedArticles(t.db, { variantId: v, language: 'uk', articles: [{}] });
      const [a] = s.articleIds as [string];
      await write([a], [row(a, 'uk', 'gone', vec(1, 0))]);
      expect((await store.nearest('uk', E0, 50)).some((h) => h.articleId === a)).toBe(true);

      await t.db.delete(article).where(eq(article.id, a));

      expect((await store.nearest('uk', E0, 50)).some((h) => h.articleId === a)).toBe(false);
    });
  });

  describe('monthly count', () => {
    const readMonth = async (month: string) =>
      (await t.db.select().from(searchMonth).where(eq(searchMonth.month, month)))[0];

    it('creates the month with 1 on its first search', async () => {
      const count = createMonthlyCount(t.db);
      expect(await count.tryCount('2031-02-01', 50_000)).toBe(true);
      expect((await readMonth('2031-02-01'))!.searches).toBe(1);
    });

    it('counts up to the limit, then refuses and leaves the row unchanged', async () => {
      const count = createMonthlyCount(t.db);
      const results = [];
      for (let i = 0; i < 5; i++) results.push(await count.tryCount('2031-03-01', 3));
      expect(results).toEqual([true, true, true, false, false]);
      expect((await readMonth('2031-03-01'))!.searches).toBe(3);
    });

    it('lets exactly one of two concurrent searches through at limit - 1', async () => {
      await t.db.insert(searchMonth).values({ month: '2031-05-01', searches: 9 });
      const count = createMonthlyCount(t.db);
      const results = await Promise.all([count.tryCount('2031-05-01', 10), count.tryCount('2031-05-01', 10)]);
      expect(results.filter(Boolean)).toHaveLength(1);
      expect((await readMonth('2031-05-01'))!.searches).toBe(10);
    });

    it('counts each month separately', async () => {
      const count = createMonthlyCount(t.db);
      expect(await count.tryCount('2031-06-01', 1)).toBe(true);
      expect(await count.tryCount('2031-06-01', 1)).toBe(false);
      expect(await count.tryCount('2031-07-01', 1)).toBe(true);
    });
  });
});
