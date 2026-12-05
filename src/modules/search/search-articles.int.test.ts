import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { passage, searchMonth } from '@/shared/db/schema';
import { createFakeEmbedder } from '../../../tests/helpers/fake-embedder';
import { createTestDb } from '../../../tests/helpers/db';
import { seedArticles, seedPassages, vectorAt } from '../../../tests/helpers/seed-articles';
import { seedIssue } from '../../../tests/helpers/seed-issues';
import { buildPassages } from './application/build-passages';
import { searchArticles, type SearchDeps } from './application/search-articles';
import { kyivMonth } from './domain/month';
import { createMinuteWindow } from './infra/minute-window';
import { createMonthlyCount } from './infra/monthly-count';
import { createPassageStore } from './infra/passage-store';

const DIM = 512;
const BAR = 0.5;
const NOW = new Date('2031-05-10T10:00:00Z');
const QUESTION = 'як знизити тиск без ліків';

/** Search by meaning against real passages (AC-01, AC-04, AC-05). */
describe('searchArticles on PGlite', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let embedder: ReturnType<typeof createFakeEmbedder>;
  let q: number[];
  let year = 3200;

  beforeAll(async () => {
    t = await createTestDb();
    embedder = createFakeEmbedder(DIM);
    q = (await embedder.embed([QUESTION]))[0]!;
  });
  afterAll(async () => {
    await t.close();
  });

  const deps = (): SearchDeps => ({
    embedder,
    index: createPassageStore(t.db),
    count: createMonthlyCount(t.db),
    window: createMinuteWindow(),
    now: () => NOW,
    monthlyLimit: 1000,
    minSimilarity: BAR,
    log: vi.fn(),
  });

  const variant = async (language: 'uk' | 'ru') => {
    const s = await seedIssue(t.db, { year: ++year, numbers: [1], variants: [{ language, published: true }] });
    return s.variantIds[language]!;
  };
  /** Articles of one language with one passage each at the given similarities. */
  const articlesAt = async (language: 'uk' | 'ru', sims: number[]) => {
    const seeded = await seedArticles(t.db, {
      variantId: await variant(language),
      language,
      articles: sims.map(() => ({})),
    });
    await seedPassages(
      t.db,
      seeded.articleIds.map((articleId, i) => ({
        articleId,
        language,
        content: `${language} passage ${i} at ${sims[i]}`,
        embedding: vectorAt(q, sims[i]!, i),
      })),
    );
    return seeded.articleIds;
  };
  const search = (d: SearchDeps, language: 'uk' | 'ru', question = QUESTION) =>
    searchArticles({ language, question, addressKey: '198.51.100.7' }, d);

  /** The database is shared across tests, so each test clears the passages of earlier ones. */
  const reset = async () => {
    await t.db.delete(passage);
  };

  it('AC-01: returns the articles over the bar, closest first, with their best excerpt', async () => {
    await reset();
    const [far, near, mid] = await (async () => {
      const ids = await articlesAt('uk', [0.6, 0.95, 0.8]);
      return ids as [string, string, string];
    })();
    await articlesAt('uk', [0.3]); // under the bar: never shown
    const out = await search(deps(), 'uk');
    expect(out).toEqual({
      kind: 'found',
      language: 'uk',
      fallback: false,
      hits: [
        { articleId: near, excerpt: 'uk passage 1 at 0.95' },
        { articleId: mid, excerpt: 'uk passage 2 at 0.8' },
        { articleId: far, excerpt: 'uk passage 0 at 0.6' },
      ],
    });
  });

  it('shows the best passage of an article as its excerpt', async () => {
    await reset();
    const [id] = await articlesAt('uk', [0.7]);
    await seedPassages(t.db, [
      { articleId: id!, language: 'uk', content: 'better passage', embedding: vectorAt(q, 0.9, 5) },
      { articleId: id!, language: 'uk', content: 'worse passage', embedding: vectorAt(q, 0.55, 6) },
    ]);
    const out = await search(deps(), 'uk');
    expect(out).toEqual({
      kind: 'found',
      language: 'uk',
      fallback: false,
      hits: [{ articleId: id, excerpt: 'better passage' }],
    });
  });

  it('caps the results at 10, keeping the closest', async () => {
    await reset();
    const sims = Array.from({ length: 12 }, (_, i) => 0.95 - i * 0.02); // 0.95 … 0.73, all over the bar
    const ids = await articlesAt('uk', sims);
    const out = await search(deps(), 'uk');
    expect(out.kind).toBe('found');
    if (out.kind !== 'found') return;
    expect(out.hits.map((h) => h.articleId)).toEqual(ids.slice(0, 10));
  });

  it('the bar: an article just under it is not shown, one just over is', async () => {
    await reset();
    const [under, over] = await articlesAt('uk', [BAR - 0.02, BAR + 0.02]);
    const out = await search(deps(), 'uk');
    expect(out.kind).toBe('found');
    if (out.kind !== 'found') return;
    expect(out.hits.map((h) => h.articleId)).toEqual([over]);
    expect(out.hits.map((h) => h.articleId)).not.toContain(under);
  });

  it('AC-05: uk page, nothing in uk over the bar, ru over it: the ru articles under fallback', async () => {
    await reset();
    await articlesAt('uk', [0.2, 0.4]);
    const [r1, r2] = await articlesAt('ru', [0.7, 0.9]);
    const out = await search(deps(), 'uk');
    expect(out).toEqual({
      kind: 'found',
      language: 'ru',
      fallback: true,
      hits: [
        { articleId: r2, excerpt: 'ru passage 1 at 0.9' },
        { articleId: r1, excerpt: 'ru passage 0 at 0.7' },
      ],
    });
  });

  it('AC-05: uk hits over the bar suppress the ru fallback entirely', async () => {
    await reset();
    const [u] = await articlesAt('uk', [0.7]);
    await articlesAt('ru', [0.99]);
    const out = await search(deps(), 'uk');
    expect(out).toEqual({
      kind: 'found',
      language: 'uk',
      fallback: false,
      hits: [{ articleId: u, excerpt: 'uk passage 0 at 0.7' }],
    });
  });

  it('AC-05: a ru page only ever gets ru articles, and gets nothing when none match (no uk fallback)', async () => {
    await reset();
    await articlesAt('uk', [0.99]);
    await articlesAt('ru', [0.2]);
    expect(await search(deps(), 'ru')).toEqual({ kind: 'nothing' });
  });

  it('AC-04: nothing over the bar in uk or ru gives nothing, never loosely related articles', async () => {
    await reset();
    await articlesAt('uk', [0.3, 0.45]);
    await articlesAt('ru', [0.1]);
    expect(await search(deps(), 'uk', 'ремонт автомобіля')).toEqual({ kind: 'nothing' });
  });

  it('counts each accepted search once in the Kyiv month, and refusals not at all', async () => {
    await reset();
    const d = deps();
    const month = kyivMonth(NOW);
    const read = async () =>
      (await t.db.select().from(searchMonth).where(eq(searchMonth.month, month)))[0]?.searches ?? 0;
    const before = await read();
    await search(d, 'uk');
    await search(d, 'uk');
    await search(d, 'uk', '   ');
    expect((await read()) - before).toBe(2);
  });

  it('AC-03: at the monthly limit the search is unavailable and the provider is not called', async () => {
    await reset();
    await t.db.insert(searchMonth).values({ month: '2032-01-01', searches: 5 });
    const embed = vi.spyOn(embedder, 'embed');
    embed.mockClear();
    const d = { ...deps(), now: () => new Date('2032-01-15T12:00:00Z'), monthlyLimit: 5 };
    expect(await search(d, 'uk')).toEqual({ kind: 'unavailable' });
    expect(embed).not.toHaveBeenCalled();
    embed.mockRestore();
  });

  it('AC-03b: the 21st search within a minute from one address is too_many; another address still works', async () => {
    await reset();
    const d = deps();
    for (let i = 0; i < 20; i++) {
      expect((await search(d, 'uk')).kind).not.toBe('too_many');
    }
    expect(await search(d, 'uk')).toEqual({ kind: 'too_many' });
    const other = await searchArticles({ language: 'uk', question: QUESTION, addressKey: '198.51.100.8' }, d);
    expect(other.kind).not.toBe('too_many');
  });

  it('building passages never touches the monthly count, even for 1200 passages', async () => {
    const readAll = async () => JSON.stringify(await t.db.select().from(searchMonth));
    const before = await readAll();
    const body = Array.from({ length: 1200 }, (_, i) => ({
      kind: 'paragraph' as const,
      text: `One ${i}. Two ${i}.`,
    }));
    const rows = await buildPassages([{ articleId: 'x', language: 'uk', title: 'T', body }], embedder);
    expect(rows).toHaveLength(1200);
    expect(await readAll()).toBe(before);
  });
});
