import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newId } from '@/shared/ids';
import { createTestDb } from '../../../../tests/helpers/db';
import { seedIssue } from '../../../../tests/helpers/seed-issues';
import { createIssueListReader } from './issue-list-reader';

describe('Drizzle IssueListReader (AC-07)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let reader: ReturnType<typeof createIssueListReader>;
  beforeAll(async () => {
    t = await createTestDb();
    reader = createIssueListReader(t.db);
  });
  afterAll(async () => {
    await t.close();
  });

  it('has no years and no live Covers when there are no Issues', async () => {
    expect(await reader.years()).toEqual([]);
    expect(await reader.liveCovers()).toEqual([]);
  });

  describe('with Issues', () => {
    let double: Awaited<ReturnType<typeof seedIssue>>;
    let single: Awaited<ReturnType<typeof seedIssue>>;
    beforeAll(async () => {
      await seedIssue(t.db, { year: 2019, numbers: [3], variants: [{ language: 'ru', published: true }] });
      double = await seedIssue(t.db, {
        year: 2026,
        numbers: [7, 8],
        variants: [{ language: 'uk' }, { language: 'ru', published: true }],
      });
      single = await seedIssue(t.db, { year: 2026, numbers: [9], variants: [{ language: 'ru' }] });
    });

    it('lists the years newest first', async () => {
      expect(await reader.years()).toEqual([2026, 2019]);
    });

    it('lists the open year by higher number, newest first, with its variants', async () => {
      const rows = await reader.issuesOfYear(2026);
      expect(rows.map((r) => [r.numberLow, r.numberHigh])).toEqual([
        [9, 9],
        [7, 8],
      ]);
      expect(rows[0]).toEqual({
        id: single.issueId,
        year: 2026,
        numberLow: 9,
        numberHigh: 9,
        variants: [{ id: single.variantIds.ru, language: 'ru', coverVersion: single.coverVersions.ru, publishedAt: null }],
      });
      const doubleVariants = rows[1]!.variants;
      expect(doubleVariants.map((v) => v.language).sort()).toEqual(['ru', 'uk']);
      expect(doubleVariants.find((v) => v.language === 'ru')!.publishedAt).toBeInstanceOf(Date);
    });

    it('lists nothing for a year without Issues', async () => {
      expect(await reader.issuesOfYear(2020)).toEqual([]);
    });

    it('finds a variant by id with its Issue key', async () => {
      expect(await reader.variantById(double.variantIds.uk!)).toEqual({
        id: double.variantIds.uk,
        issueId: double.issueId,
        language: 'uk',
        coverVersion: double.coverVersions.uk,
        publishedAt: null,
        key: { year: 2026, low: 7, high: 8 },
      });
    });

    it.each(['not-a-uuid', newId()])('answers null for the variant id %s', async (id) => {
      expect(await reader.variantById(id)).toBeNull();
    });

    it('lists every live Cover (variant id, version)', async () => {
      const live = await reader.liveCovers();
      expect(live).toHaveLength(4);
      expect(live).toContainEqual({ variantId: double.variantIds.uk, version: double.coverVersions.uk });
      expect(live).toContainEqual({ variantId: single.variantIds.ru, version: single.coverVersions.ru });
    });
  });
});
