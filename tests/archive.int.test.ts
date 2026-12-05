import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- the test composes the public archive with real infra itself
import { createArchivePublic } from '@/modules/issues/infra/compose';
import { article, articleAddress, issue, issueVariant } from '@/shared/db/schema';
import { createTestDb } from './helpers/db';
import { seedArticles } from './helpers/seed-articles';
import { seedIssue, seedIssueScale } from './helpers/seed-issues';

const NOW = new Date('2026-12-05T00:00:00Z');

/** ADR-0001: no page cache — a row written between two reads shows on the second read (AC-10). */
describe('archive freshness (AC-10)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let dir: string;
  let archive: ReturnType<typeof createArchivePublic>;

  beforeAll(async () => {
    t = await createTestDb();
    dir = await mkdtemp(path.join(tmpdir(), 'archive-fresh-'));
    archive = createArchivePublic(t.db, dir);
  });
  afterAll(async () => {
    await t.close();
    await rm(dir, { recursive: true, force: true });
  });

  it('a variant published between two reads appears on the second read, and its neighbour links to it', async () => {
    await seedIssue(t.db, { year: 2026, numbers: [11], variants: [{ language: 'ru', published: true }] });
    const r12 = await seedIssue(t.db, { year: 2026, numbers: [12], variants: [{ language: 'ru', published: false }] });

    expect((await archive.listArchiveYear('ru', '2026', NOW)).tiles.map((x) => x.key)).toEqual(['2026-11']);
    expect((await archive.getIssuePage('ru', '2026-11')).next).toBeNull();

    await t.db.update(issueVariant).set({ publishedAt: new Date() }).where(eq(issueVariant.id, r12.variantIds.ru!));

    expect((await archive.listArchiveYear('ru', '2026', NOW)).tiles.map((x) => x.key)).toEqual(['2026-12', '2026-11']);
    expect((await archive.getIssuePage('ru', '2026-11')).next).toEqual({ key: '2026-12', label: '№12, 2026' });
  });

  it('a replaced article set shows only the new titles, in paper order', async () => {
    const s = await seedIssue(t.db, { year: 2026, numbers: [13], variants: [{ language: 'ru', published: true }] });
    const variantId = s.variantIds.ru!;
    await seedArticles(t.db, { variantId, language: 'ru', articles: [{ title: 'Old one' }, { title: 'Old two' }] });
    expect((await archive.getIssuePage('ru', '2026-13')).articles.map((a) => a.title)).toEqual(['Old one', 'Old two']);

    await t.db.delete(articleAddress).where(eq(articleAddress.variantId, variantId));
    await t.db.delete(article).where(eq(article.variantId, variantId));
    await seedArticles(t.db, {
      variantId,
      language: 'ru',
      articles: [{ title: 'New one' }, { title: 'New two' }, { title: 'New three' }],
    });

    const page = await archive.getIssuePage('ru', '2026-13');
    expect(page.articles.map((a) => a.title)).toEqual(['New one', 'New two', 'New three']);
    expect(page.articleCount).toBe(3);
  });
});

/** spec §6: archive year page and Issue page reads with 600 Issues, p95 ≤ 500 ms. Timings are printed. */
describe('archive latency with 600 Issues (spec §6)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let dir: string;
  let archive: ReturnType<typeof createArchivePublic>;
  const RUNS = 20;

  const p95 = (ms: number[]) => [...ms].sort((a, b) => a - b)[Math.ceil(0.95 * ms.length) - 1]!;
  async function time(run: () => Promise<unknown>): Promise<number[]> {
    const out: number[] = [];
    for (let i = 0; i < RUNS; i++) {
      const started = performance.now();
      await run();
      out.push(performance.now() - started);
    }
    return out;
  }

  beforeAll(async () => {
    t = await createTestDb();
    dir = await mkdtemp(path.join(tmpdir(), 'archive-scale-'));
    archive = createArchivePublic(t.db, dir);
    await seedIssueScale(t.db);
    const [v] = await t.db
      .select({ id: issueVariant.id })
      .from(issueVariant)
      .innerJoin(issue, eq(issue.id, issueVariant.issueId))
      .where(and(eq(issue.year, 2010), eq(issue.numberHigh, 5), eq(issueVariant.language, 'ru')));
    const articles = Array.from({ length: 100 }, (_, i) => ({ title: `Test article ${i + 1}`, slug: `test-${i + 1}` }));
    await seedArticles(t.db, { variantId: v!.id, language: 'ru', articles });
  }, 120_000);
  afterAll(async () => {
    await t.close();
    await rm(dir, { recursive: true, force: true });
  });

  it('reads an archive year page within p95 ≤ 500 ms', async () => {
    const view = await archive.listArchiveYear('ru', '2010', NOW);
    expect(view.tiles).toHaveLength(23);
    expect(view.years.length).toBeGreaterThanOrEqual(25);
    const ms = await time(() => archive.listArchiveYear('ru', '2010', NOW));
    console.log(`archive year page p95 ${p95(ms).toFixed(1)} ms`);
    expect(p95(ms)).toBeLessThanOrEqual(500);
  });

  it('reads an Issue page with 100 articles within p95 ≤ 500 ms', async () => {
    const page = await archive.getIssuePage('ru', '2010-05');
    expect(page.articleCount).toBe(100);
    expect(page.previous?.key).toBe('2010-04');
    const ms = await time(() => archive.getIssuePage('ru', '2010-05'));
    console.log(`Issue page p95 ${p95(ms).toFixed(1)} ms`);
    expect(p95(ms)).toBeLessThanOrEqual(500);
  });
});
