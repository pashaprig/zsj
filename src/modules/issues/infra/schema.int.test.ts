import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rollbackLast } from '@/shared/db/migrations';
import { newId } from '@/shared/ids';
import { createTestDb } from '../../../../tests/helpers/db';
import { seedIssue, seedIssueScale } from '../../../../tests/helpers/seed-issues';

/** create_issue migration (data-model.md): identity keys reject duplicates, FKs guard deletes, reverts cleanly. */
describe('create_issue migration', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.close();
  });

  const RELATIONS = [
    'issue',
    'issue_number',
    'issue_number_issue_id_idx',
    'issue_number_year_number_pk',
    'issue_variant',
    'issue_variant_issue_language_uq',
    'issue_variant_published_language_idx',
    'issue_year_number_high_uq',
  ];
  const relations = async () =>
    (
      await t.client.query<{ relname: string }>(
        `SELECT relname FROM pg_class WHERE relname = ANY($1::text[]) ORDER BY relname`,
        [RELATIONS],
      )
    ).rows.map((r) => r.relname);

  const insertIssue = async (year: number, numbers: number[]) => {
    const id = newId();
    await t.client.query('INSERT INTO issue (id, year, number_low, number_high) VALUES ($1, $2, $3, $4)', [
      id,
      year,
      numbers[0],
      numbers[numbers.length - 1],
    ]);
    for (const n of numbers) {
      await t.client.query('INSERT INTO issue_number (year, number, issue_id) VALUES ($1, $2, $3)', [year, n, id]);
    }
    return id;
  };
  const insertVariant = (issueId: string, language: string) =>
    t.client.query('INSERT INTO issue_variant (id, issue_id, language, cover_version) VALUES ($1, $2, $3, $4)', [
      newId(),
      issueId,
      language,
      newId(),
    ]);

  it('creates the three tables and their keys', async () => {
    expect(await relations()).toEqual(RELATIONS);
  });

  it('refuses a single number held by a double issue, and the other way round (AC-04)', async () => {
    await insertIssue(2026, [7, 8]);
    await expect(insertIssue(2026, [7])).rejects.toThrow(/issue_number_year_number_pk|duplicate key/i);
    await insertIssue(2025, [3]);
    await expect(insertIssue(2025, [3, 4])).rejects.toThrow(/issue_number_year_number_pk|duplicate key/i);
  });

  it('refuses a second variant of one language in an Issue (AC-06)', async () => {
    const id = await insertIssue(2024, [11]);
    await insertVariant(id, 'ru');
    await expect(insertVariant(id, 'ru')).rejects.toThrow(/issue_variant_issue_language_uq|duplicate key/i);
    await insertVariant(id, 'uk');
  });

  it('refuses to delete an Issue that has a variant, cascades held numbers of a variant-less one', async () => {
    const withVariant = await insertIssue(2023, [5]);
    await insertVariant(withVariant, 'uk');
    await expect(t.client.query('DELETE FROM issue WHERE id = $1', [withVariant])).rejects.toThrow(
      /issue_variant_issue_id_issue_id_fk|foreign key/i,
    );

    const bare = await insertIssue(2023, [6]);
    await t.client.query('DELETE FROM issue WHERE id = $1', [bare]);
    const held = await t.client.query('SELECT 1 FROM issue_number WHERE issue_id = $1', [bare]);
    expect(held.rows).toHaveLength(0);
  });

  it('seedIssue inserts an Issue with its held numbers and variants', async () => {
    const seeded = await seedIssue(t.db, {
      year: 2022,
      numbers: [7, 8],
      variants: [{ language: 'ru', published: true }, { language: 'uk' }],
    });
    const nums = await t.client.query<{ number: number }>(
      'SELECT number FROM issue_number WHERE issue_id = $1 ORDER BY number',
      [seeded.issueId],
    );
    expect(nums.rows.map((r) => r.number)).toEqual([7, 8]);
    const vs = await t.client.query<{ language: string; published: boolean }>(
      'SELECT language, published_at IS NOT NULL AS published FROM issue_variant WHERE issue_id = $1 ORDER BY language',
      [seeded.issueId],
    );
    expect(vs.rows).toEqual([
      { language: 'ru', published: true },
      { language: 'uk', published: false },
    ]);
    expect(Object.keys(seeded.variantIds).sort()).toEqual(['ru', 'uk']);
  });

  it('reverts with its down pair, then re-applies empty', async () => {
    // the three article-search migrations sit on top of create_issue; revert them first
    for (let i = 0; i < 3; i++) await rollbackLast(t.client);
    expect(await rollbackLast(t.client)).toMatch(/^\d{4}_create_issue$/);
    expect(await relations()).toEqual([]);
    await t.migrate();
    expect(await relations()).toEqual(RELATIONS);
    expect((await t.client.query('SELECT 1 FROM issue')).rows).toHaveLength(0);
  });

  it('seedIssueScale inserts 600 Issues, Russian-only before 2022', async () => {
    await seedIssueScale(t.db);
    const count = await t.client.query<{ n: number }>('SELECT count(*)::int AS n FROM issue');
    expect(count.rows[0]!.n).toBe(600);
    const ukBefore2022 = await t.client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM issue_variant v JOIN issue i ON i.id = v.issue_id
        WHERE i.year < 2022 AND v.language = 'uk'`,
    );
    expect(ukBefore2022.rows[0]!.n).toBe(0);
    const doubles = await t.client.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM issue WHERE number_low <> number_high',
    );
    expect(doubles.rows[0]!.n).toBeGreaterThan(0);
  });
});
