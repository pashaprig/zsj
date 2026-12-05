import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rollbackLast } from '@/shared/db/migrations';
import { newId } from '@/shared/ids';
import { createTestDb } from '../../../../tests/helpers/db';

/** article-search migrations (data-model.md): seven tables, keys, cascade / set-null rules, apply and revert. */
describe('article-search tables (create_article, create_passage, create_variant_preview)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.close();
  });

  const RELATIONS = [
    'article',
    'article_address',
    'article_address_article_id_idx',
    'article_tag',
    'article_tag_tag_id_idx',
    'article_variant_position_uq',
    'passage',
    'passage_article_id_idx',
    'search_month',
    'tag',
    'tag_language_key_uq',
    'variant_preview',
    'variant_preview_session_id_idx',
  ];
  const relations = async () =>
    (
      await t.client.query<{ relname: string }>(
        `SELECT relname FROM pg_class WHERE relname = ANY($1::text[]) ORDER BY relname`,
        [RELATIONS],
      )
    ).rows.map((r) => r.relname);
  const count = async (sql: string, params: unknown[]) =>
    (await t.client.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${sql}`, params)).rows[0]!.n;

  const vec = () => `[${Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0)).join(',')}]`;

  let nextNumber = 1;
  const insertVariant = async () => {
    const n = nextNumber++;
    const issueId = newId();
    await t.client.query('INSERT INTO issue (id, year, number_low, number_high) VALUES ($1, 2026, $2, $2)', [issueId, n]);
    const variantId = newId();
    await t.client.query(
      'INSERT INTO issue_variant (id, issue_id, language, cover_version) VALUES ($1, $2, $3, $4)',
      [variantId, issueId, 'uk', newId()],
    );
    return variantId;
  };
  const insertArticle = async (variantId: string, position: number) => {
    const id = newId();
    await t.client.query(
      `INSERT INTO article (id, variant_id, position, title, slug, body, seo_title, seo_description)
       VALUES ($1, $2, $3, 'T', 's', '[]'::jsonb, 'st', 'sd')`,
      [id, variantId, position],
    );
    return id;
  };
  const insertSession = async () => {
    const id = newId();
    await t.client.query(
      `INSERT INTO admin_session (id, token_hmac, password_fingerprint, signed_in_at, expires_at)
       VALUES ($1, $2, 'fp', now(), now() + interval '1 hour')`,
      [id, newId()],
    );
    return id;
  };

  it('creates the seven tables and their indexes, and no index on passage.embedding', async () => {
    expect(await relations()).toEqual(RELATIONS);
    const idx = await t.client.query<{ indexdef: string }>(`SELECT indexdef FROM pg_indexes WHERE tablename = 'passage'`);
    expect(idx.rows.filter((r) => /embedding/.test(r.indexdef))).toEqual([]);
  });

  it('refuses a second address row for one (variant, slug) (AC-15b)', async () => {
    const v = await insertVariant();
    await t.client.query(`INSERT INTO article_address (variant_id, slug) VALUES ($1, 'bronhit')`, [v]);
    await expect(
      t.client.query(`INSERT INTO article_address (variant_id, slug) VALUES ($1, 'bronhit')`, [v]),
    ).rejects.toThrow(/article_address_variant_id_slug_pk|duplicate key/i);
  });

  it('refuses a second article at one (variant, position)', async () => {
    const v = await insertVariant();
    await insertArticle(v, 1);
    await expect(insertArticle(v, 1)).rejects.toThrow(/article_variant_position_uq|duplicate key/i);
  });

  it('deleting an article keeps its address rows with article_id NULL', async () => {
    const v = await insertVariant();
    const a = await insertArticle(v, 1);
    await t.client.query(`INSERT INTO article_address (variant_id, slug, article_id) VALUES ($1, 'x', $2)`, [v, a]);
    await t.client.query('DELETE FROM article WHERE id = $1', [a]);
    const rows = await t.client.query<{ article_id: string | null }>(
      `SELECT article_id FROM article_address WHERE variant_id = $1 AND slug = 'x'`,
      [v],
    );
    expect(rows.rows).toEqual([{ article_id: null }]);
  });

  it('deleting an article deletes its passages and article_tag rows', async () => {
    const v = await insertVariant();
    const a = await insertArticle(v, 1);
    const tag = newId();
    await t.client.query(`INSERT INTO tag (id, language, key, name) VALUES ($1, 'uk', 'k', 'N')`, [tag]);
    await t.client.query('INSERT INTO article_tag (article_id, tag_id) VALUES ($1, $2)', [a, tag]);
    await t.client.query(
      `INSERT INTO passage (id, article_id, language, content, embedding, model) VALUES ($1, $2, 'uk', 'c', $3::vector, 'm')`,
      [newId(), a, vec()],
    );
    await t.client.query('DELETE FROM article WHERE id = $1', [a]);
    expect(await count('passage WHERE article_id = $1', [a])).toBe(0);
    expect(await count('article_tag WHERE article_id = $1', [a])).toBe(0);
  });

  it('deleting an admin session deletes its variant previews', async () => {
    const v = await insertVariant();
    const s = await insertSession();
    await t.client.query(
      `INSERT INTO variant_preview (variant_id, session_id, version, document) VALUES ($1, $2, $3, '{}'::jsonb)`,
      [v, s, newId()],
    );
    await t.client.query('DELETE FROM admin_session WHERE id = $1', [s]);
    expect(await count('variant_preview WHERE variant_id = $1', [v])).toBe(0);
  });

  it('reverts the three migrations with their down pairs, then re-applies', async () => {
    expect(await rollbackLast(t.client)).toMatch(/^\d{4}_create_variant_preview$/);
    expect(await rollbackLast(t.client)).toMatch(/^\d{4}_create_passage$/);
    expect(await rollbackLast(t.client)).toMatch(/^\d{4}_create_article$/);
    expect(await relations()).toEqual([]);
    await t.migrate();
    expect(await relations()).toEqual(RELATIONS);
  });
});
