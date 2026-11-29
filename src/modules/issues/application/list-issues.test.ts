import { describe, expect, it } from 'vitest';
import { newId } from '@/shared/ids';
import { createAdminFakes, fakeArticleCounts } from './admin-fakes.test-helpers';
import { listIssues, zeroArticleCounts } from './list-issues';

async function seeded() {
  const f = createAdminFakes();
  const add = async (
    year: number,
    low: number,
    high: number,
    langs: ('uk' | 'ru')[],
    published: ('uk' | 'ru')[] = [],
  ) => {
    const variants = langs.map((language) => ({ id: newId(), language, coverVersion: newId() }));
    await f.store.createIssue({
      issue: { id: newId(), year, numberLow: low, numberHigh: high },
      numbers: [low, high],
      variants,
    });
    for (const v of variants)
      if (published.includes(v.language)) f.state.variants.get(v.id)!.publishedAt = new Date();
    return Object.fromEntries(variants.map((v) => [v.language, v])) as Record<
      'uk' | 'ru',
      (typeof variants)[number]
    >;
  };
  const old = await add(2019, 3, 3, ['ru'], ['ru']);
  const double = await add(2026, 7, 8, ['uk', 'ru'], ['ru']);
  const single = await add(2026, 9, 9, ['ru']);
  return { f, old, double, single };
}

describe('listIssues (AC-07)', () => {
  it('is empty with no Issues', async () => {
    const f = createAdminFakes();
    expect(await listIssues(f)).toEqual({ years: [], openYear: null, issues: [] });
  });

  it('opens the newest year, rows by higher number, each language with its state', async () => {
    const { f, double, single } = await seeded();
    const counts = fakeArticleCounts({ [double.ru.id]: 14 });
    const list = await listIssues({ ...f, articleCounts: counts });
    expect(list.years).toEqual([2026, 2019]);
    expect(list.openYear).toBe(2026);
    expect(list.issues).toEqual([
      {
        key: '2026-09',
        label: '№9, 2026',
        variants: {
          uk: { state: 'none' },
          ru: { state: 'no_articles', variantId: single.ru.id, coverVersion: single.ru.coverVersion },
        },
      },
      {
        key: '2026-07-08',
        label: '№7–8, 2026',
        variants: {
          uk: { state: 'no_articles', variantId: double.uk.id, coverVersion: double.uk.coverVersion },
          ru: {
            state: 'published',
            variantId: double.ru.id,
            coverVersion: double.ru.coverVersion,
            articleCount: 14,
          },
        },
      },
    ]);
  });

  it('opens the requested year when it has Issues', async () => {
    const { f, old } = await seeded();
    const list = await listIssues(f, 2019);
    expect(list.openYear).toBe(2019);
    expect(list.issues.map((i) => i.key)).toEqual(['2019-03']);
    expect(list.issues[0]!.variants.ru).toMatchObject({
      state: 'published',
      variantId: old.ru.id,
      articleCount: 0,
    });
  });

  it('opens the newest year when the requested one has no Issues', async () => {
    const { f } = await seeded();
    expect((await listIssues(f, 2020)).openYear).toBe(2026);
  });

  it('asks article counts only for published variants', async () => {
    const { f, double, old } = await seeded();
    const asked: string[][] = [];
    await listIssues({
      ...f,
      articleCounts: {
        countPublished: async (ids) => {
          asked.push([...ids]);
          return new Map();
        },
      },
    });
    expect(asked).toEqual([[double.ru.id]]);
    expect(old).toBeTruthy();
  });
});

describe('zeroArticleCounts', () => {
  it('counts 0 for every variant until article-search wires its counts', async () => {
    expect([...(await zeroArticleCounts.countPublished(['a', 'b']))]).toEqual([
      ['a', 0],
      ['b', 0],
    ]);
  });
});
