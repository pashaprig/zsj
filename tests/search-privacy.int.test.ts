import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
/* eslint-disable no-restricted-imports -- the test composes the search use case with real infra itself */
import {
  searchArticles,
  type SearchDeps,
} from '@/modules/search/application/search-articles';
import { createMinuteWindow } from '@/modules/search/infra/minute-window';
import { createMonthlyCount } from '@/modules/search/infra/monthly-count';
import { createPassageStore } from '@/modules/search/infra/passage-store';
/* eslint-enable no-restricted-imports */
import { EmbedderUnavailable } from '@/shared/embeddings';
import { createTestDb } from './helpers/db';
import { createFakeEmbedder } from './helpers/fake-embedder';
import { seedArticles, seedPassages, vectorAt } from './helpers/seed-articles';
import { seedIssue } from './helpers/seed-issues';

// QG-3 (data-model.md §Test fixtures): the question is recorded nowhere.
const MARKER = 'test-marker-question-7f3a';

describe('search privacy (QG-3)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  const embedder = createFakeEmbedder(512);

  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.close();
  });

  /** Every text / varchar / json / jsonb column of every public table, searched for the marker. */
  async function tablesHoldingMarker(): Promise<string[]> {
    const cols = (await t.client.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema = 'public'
         AND data_type IN ('text', 'character varying', 'json', 'jsonb')`,
    )).rows;
    expect(cols.length).toBeGreaterThan(5); // the scan really sees the schema
    const found: string[] = [];
    for (const c of cols) {
      const res = await t.client.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM "${c.table_name}" WHERE "${c.column_name}"::text LIKE $1`,
        [`%${MARKER}%`],
      );
      if (res.rows[0]!.n > 0) found.push(`${c.table_name}.${c.column_name}`);
    }
    return found;
  }

  it('after found, nothing, too_many, unavailable and provider-failure searches: no table, column or log holds the question', async () => {
    const logCalls: unknown[][] = [];
    const sinks = [
      vi.spyOn(console, 'log'),
      vi.spyOn(console, 'info'),
      vi.spyOn(console, 'warn'),
      vi.spyOn(console, 'error'),
      vi.spyOn(console, 'debug'),
    ];
    const stdout = vi.spyOn(process.stdout, 'write');
    const stderr = vi.spyOn(process.stderr, 'write');
    for (const s of [...sinks, stdout, stderr]) s.mockImplementation(((...a: unknown[]) => {
      logCalls.push(a);
      return true;
    }) as never);

    try {
      const issue = await seedIssue(t.db, { year: 3300, numbers: [1], variants: [{ language: 'uk', published: true }] });
      const { articleIds } = await seedArticles(t.db, {
        variantId: issue.variantIds.uk!,
        language: 'uk',
        articles: [{}],
      });
      const q = (await embedder.embed([MARKER]))[0]!;
      await seedPassages(t.db, [
        { articleId: articleIds[0]!, language: 'uk', content: 'A synthetic passage.', embedding: vectorAt(q, 0.9) },
      ]);

      const appLog = vi.fn();
      const base: SearchDeps = {
        embedder,
        index: createPassageStore(t.db),
        count: createMonthlyCount(t.db),
        window: createMinuteWindow(),
        now: () => new Date('2033-02-10T10:00:00Z'),
        monthlyLimit: 1000,
        minSimilarity: 0.5,
        log: appLog,
      };
      const run = (d: SearchDeps, addressKey = '203.0.113.9', language: 'uk' | 'ru' = 'uk') =>
        searchArticles({ language, question: MARKER, addressKey }, d);

      expect((await run(base)).kind).toBe('found');
      expect((await run(base, '203.0.113.10', 'ru')).kind).toBe('nothing');
      expect((await run({ ...base, monthlyLimit: 0 })).kind).toBe('unavailable');
      const failing = {
        ...base,
        embedder: {
          ...embedder,
          embed: async () => {
            throw new EmbedderUnavailable('provider down');
          },
        },
      };
      expect((await run(failing, '203.0.113.11')).kind).toBe('unavailable');
      const tight = { ...base, window: { allow: () => false } };
      expect((await run(tight, '203.0.113.12')).kind).toBe('too_many');

      expect(await tablesHoldingMarker()).toEqual([]);
      expect(JSON.stringify(appLog.mock.calls)).not.toContain(MARKER);
      expect(JSON.stringify(logCalls)).not.toContain(MARKER);
    } finally {
      for (const s of [...sinks, stdout, stderr]) s.mockRestore();
    }
  });

  it('the scan is able to find the marker (a planted copy is detected)', async () => {
    await t.client.query(`CREATE TABLE privacy_probe (note text)`);
    await t.client.query(`INSERT INTO privacy_probe VALUES ($1)`, [MARKER]);
    expect(await tablesHoldingMarker()).toEqual(['privacy_probe.note']);
    await t.client.query(`DROP TABLE privacy_probe`);
  });
});
