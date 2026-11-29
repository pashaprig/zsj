import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as schema from '@/shared/db/schema';
import { ConflictError, NotFoundError } from '@/shared/errors';
import { newId } from '@/shared/ids';
import { createTestDb } from '../../../../tests/helpers/db';
import { seedIssue } from '../../../../tests/helpers/seed-issues';
import { createIssueStore } from './issue-store';

const variant = (language: 'uk' | 'ru') => ({ id: newId(), language, coverVersion: newId() });
const issueRow = (year: number, low: number, high = low) => ({ id: newId(), year, numberLow: low, numberHigh: high });
const numbersOf = (low: number, high: number) => (low === high ? [low] : [low, high]);

async function rejection(p: Promise<unknown>): Promise<unknown> {
  return p.then(
    () => {
      throw new Error('expected a rejection');
    },
    (e: unknown) => e,
  );
}

describe('Drizzle IssueStore (AC-04, AC-06, AC-09, AC-10, AC-10b)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let store: ReturnType<typeof createIssueStore>;
  beforeAll(async () => {
    t = await createTestDb();
    store = createIssueStore(t.db);
  });
  afterAll(async () => {
    await t.close();
  });

  const count = async (sql: string, params: unknown[] = []) =>
    (await t.client.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${sql}`, params)).rows[0]!.n;

  const create = (year: number, low: number, high = low, langs: ('uk' | 'ru')[] = ['uk']) => {
    const issue = issueRow(year, low, high);
    const variants = langs.map(variant);
    return { issue, variants, run: () => store.createIssue({ issue, numbers: numbersOf(low, high), variants }) };
  };

  describe('create (AC-04)', () => {
    it('inserts the Issue, its held numbers and its variants, unpublished', async () => {
      const c = create(2010, 3, 3, ['uk', 'ru']);
      await c.run();
      const found = await store.findIssue({ year: 2010, low: 3, high: 3 });
      expect(found).toMatchObject({ id: c.issue.id, year: 2010, numberLow: 3, numberHigh: 3 });
      expect(found!.variants.map((v) => [v.language, v.publishedAt]).sort()).toEqual([
        ['ru', null],
        ['uk', null],
      ]);
    });

    it('names the holder of a number before and after the insert, in both orders', async () => {
      await create(2011, 7, 8).run();
      expect(await store.findHolder(2011, [7])).toEqual({ year: 2011, low: 7, high: 8 });
      expect(await store.findHolder(2011, [9])).toBeNull();
      const err = await rejection(create(2011, 8).run());
      expect(err).toBeInstanceOf(ConflictError);
      expect((err as ConflictError).details).toEqual({ reason: 'issue_exists', holder_key: '2011-07-08' });

      await create(2012, 8).run();
      expect((await rejection(create(2012, 7, 8).run()) as ConflictError).details).toEqual({
        reason: 'issue_exists',
        holder_key: '2012-08',
      });
    });

    it('keeps exactly one Issue when the same create is sent twice at once', async () => {
      const a = create(2013, 11);
      const b = create(2013, 11);
      const results = await Promise.allSettled([a.run(), b.run()]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
      expect((failed.reason as ConflictError).details).toEqual({ reason: 'issue_exists', holder_key: '2013-11' });
      expect(await count('issue WHERE year = 2013')).toBe(1);
      expect(await count('issue_variant v JOIN issue i ON i.id = v.issue_id WHERE i.year = 2013')).toBe(1);
    });

    it('finds an Issue only by its exact key', async () => {
      await create(2014, 5, 6).run();
      expect(await store.findIssue({ year: 2014, low: 6, high: 6 })).toBeNull();
      expect(await store.findIssue({ year: 2014, low: 5, high: 6 })).not.toBeNull();
    });
  });

  describe('add variant (AC-06)', () => {
    it('refuses a taken language naming the existing variant, adds the free one', async () => {
      const s = await seedIssue(t.db, { year: 2015, numbers: [1], variants: [{ language: 'ru' }] });
      const err = await rejection(store.addVariant(s.issueId, variant('ru')));
      expect((err as ConflictError).details).toEqual({ reason: 'language_taken', variant_id: s.variantIds.ru });
      await store.addVariant(s.issueId, variant('uk'));
      expect(await count('issue_variant WHERE issue_id = $1', [s.issueId])).toBe(2);
    });

    it('answers NotFound when the Issue is gone', async () => {
      await expect(store.addVariant(newId(), variant('uk'))).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('replace Cover version (AC-08)', () => {
    it('sets the new version and returns the old one, published or not', async () => {
      const s = await seedIssue(t.db, { year: 2016, numbers: [2], variants: [{ language: 'ru', published: true }] });
      const next = newId();
      expect(await store.replaceCoverVersion(s.variantIds.ru!, next)).toBe(s.coverVersions.ru);
      const row = await t.client.query<{ cover_version: string; published: boolean }>(
        'SELECT cover_version, published_at IS NOT NULL AS published FROM issue_variant WHERE id = $1',
        [s.variantIds.ru],
      );
      expect(row.rows[0]).toEqual({ cover_version: next, published: true });
    });

    it.each([newId(), 'not-a-uuid'])('answers NotFound for the missing variant %s', async (id) => {
      await expect(store.replaceCoverVersion(id, newId())).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('delete variant (AC-09, AC-10)', () => {
    it('refuses a published variant and changes nothing', async () => {
      const s = await seedIssue(t.db, { year: 2017, numbers: [4], variants: [{ language: 'ru', published: true }] });
      const err = await rejection(store.deleteVariant(s.variantIds.ru!));
      expect((err as ConflictError).details).toEqual({ reason: 'variant_published' });
      expect(await count('issue_variant WHERE id = $1', [s.variantIds.ru])).toBe(1);
    });

    it('deletes one of two variants and keeps the Issue and the published one', async () => {
      const s = await seedIssue(t.db, {
        year: 2017,
        numbers: [5],
        variants: [{ language: 'ru', published: true }, { language: 'uk' }],
      });
      expect(await store.deleteVariant(s.variantIds.uk!)).toEqual({
        issueDeleted: false,
        coverVersion: s.coverVersions.uk,
      });
      expect(await count('issue_variant WHERE issue_id = $1', [s.issueId])).toBe(1);
      expect(await count('issue WHERE id = $1', [s.issueId])).toBe(1);
    });

    it('deletes the Issue with its last variant and frees its numbers; a second delete is NotFound', async () => {
      const s = await seedIssue(t.db, { year: 2018, numbers: [7, 8], variants: [{ language: 'uk' }] });
      expect((await store.deleteVariant(s.variantIds.uk!)).issueDeleted).toBe(true);
      expect(await count('issue WHERE id = $1', [s.issueId])).toBe(0);
      expect(await store.findHolder(2018, [7, 8])).toBeNull();
      await expect(store.deleteVariant(s.variantIds.uk!)).rejects.toBeInstanceOf(NotFoundError);
      await create(2018, 7, 8).run();
    });
  });

  describe('delete what the Admin confirmed (AC-09, review F12)', () => {
    it('refuses issue_changed and keeps everything when one of two was confirmed but it is now the last', async () => {
      const s = await seedIssue(t.db, { year: 2004, numbers: [5], variants: [{ language: 'uk' }] });
      const err = await rejection(store.deleteVariant(s.variantIds.uk!, { issueDeleted: false }));
      expect(err).toBeInstanceOf(ConflictError);
      expect((err as ConflictError).details).toEqual({ reason: 'issue_changed' });
      expect(await store.findHolder(2004, [5])).not.toBeNull();
    });

    it('refuses issue_changed when the whole Issue was confirmed but another variant exists now', async () => {
      const s = await seedIssue(t.db, { year: 2004, numbers: [6], variants: [{ language: 'uk' }, { language: 'ru' }] });
      const err = await rejection(store.deleteVariant(s.variantIds.uk!, { issueDeleted: true }));
      expect((err as ConflictError).details).toEqual({ reason: 'issue_changed' });
    });

    it('deletes when the confirmation still holds', async () => {
      const s = await seedIssue(t.db, { year: 2004, numbers: [7], variants: [{ language: 'uk' }] });
      expect((await store.deleteVariant(s.variantIds.uk!, { issueDeleted: true })).issueDeleted).toBe(true);
    });
  });

  describe('publish lock (ADR-0006, AC-10, AC-10b)', () => {
    it('a delete after a publish sees the marker and refuses', async () => {
      const s = await seedIssue(t.db, { year: 2019, numbers: [1], variants: [{ language: 'uk' }] });
      await store.withLockedVariant(s.variantIds.uk!, async (v, tx) => {
        expect(v.publishedAt).toBeNull();
        await tx.execute(`UPDATE issue_variant SET published_at = now() WHERE id = '${v.id}'`);
      });
      expect(await rejection(store.deleteVariant(s.variantIds.uk!))).toBeInstanceOf(ConflictError);
    });

    it('a publish after a delete and a recreate of the same key finds no variant', async () => {
      const s = await seedIssue(t.db, { year: 2019, numbers: [2], variants: [{ language: 'uk' }] });
      await store.deleteVariant(s.variantIds.uk!);
      await seedIssue(t.db, { year: 2019, numbers: [2], variants: [{ language: 'uk' }] });
      let ran = false;
      await expect(
        store.withLockedVariant(s.variantIds.uk!, async () => {
          ran = true;
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(ran).toBe(false);
    });

    // PGlite has one connection, so the tests above cannot show two transactions waiting on each other;
    // this pins the row locks themselves — remove a FOR UPDATE and it fails (ADR-0006).
    it('locks the Issue row and then the variant row FOR UPDATE on delete, and the variant row on publish', async () => {
      const queries: string[] = [];
      const logged = createIssueStore(
        drizzle(t.client, { schema, logger: { logQuery: (q) => queries.push(q.toLowerCase()) } }),
      );
      const locks = () => queries.filter((q) => / for update$/.test(q.trim()));

      const s = await seedIssue(t.db, { year: 2019, numbers: [4], variants: [{ language: 'uk' }, { language: 'ru' }] });
      await logged.withLockedVariant(s.variantIds.uk!, async () => undefined);
      expect(locks()).toHaveLength(1);
      expect(locks()[0]).toMatch(/from "issue_variant"/);

      queries.length = 0;
      await logged.deleteVariant(s.variantIds.ru!);
      expect(locks()).toHaveLength(2);
      expect(locks()[0]).toMatch(/from "issue"/);
      expect(locks()[1]).toMatch(/from "issue_variant"/);
    });

    it('rolls back what the callback wrote when it throws', async () => {
      const s = await seedIssue(t.db, { year: 2019, numbers: [3], variants: [{ language: 'uk' }] });
      await expect(
        store.withLockedVariant(s.variantIds.uk!, async (v, tx) => {
          await tx.execute(`UPDATE issue_variant SET published_at = now() WHERE id = '${v.id}'`);
          throw new Error('embedding failed');
        }),
      ).rejects.toThrow('embedding failed');
      expect(await count('issue_variant WHERE id = $1 AND published_at IS NULL', [s.variantIds.uk])).toBe(1);
    });
  });
});
