import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rollbackLast } from '@/shared/db/migrations';
import { newId } from '@/shared/ids';
import { createTestDb } from '../../../../tests/helpers/db';

/** admin_session migration (data-model.md): applies, enforces one row per token, reverts cleanly. */
describe('admin_session migration', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.close();
  });

  const relations = async () =>
    (
      await t.client.query<{ relname: string }>(
        `SELECT relname FROM pg_class WHERE relname IN
           ('admin_session', 'admin_session_token_hmac_uq', 'admin_session_expires_at_idx') ORDER BY relname`,
      )
    ).rows.map((r) => r.relname);

  const insert = (tokenHmac: string) =>
    t.client.query(
      `INSERT INTO admin_session (id, token_hmac, password_fingerprint, signed_in_at, expires_at)
       VALUES ($1, $2, 'fp', now(), now() + interval '7 days')`,
      [newId(), tokenHmac],
    );

  it('creates the table and both indexes', async () => {
    expect(await relations()).toEqual(['admin_session', 'admin_session_expires_at_idx', 'admin_session_token_hmac_uq']);
  });

  it('refuses a second row with the same token_hmac', async () => {
    await insert('same-hmac');
    await expect(insert('same-hmac')).rejects.toThrow(/admin_session_token_hmac_uq|unique/i);
  });

  it('reverts with its down pair, then re-applies empty', async () => {
    // Later migrations are reverted first (newest first) until this one is.
    let tag: string | null;
    do tag = await rollbackLast(t.client);
    while (tag !== null && !tag.endsWith('_create_admin_session'));
    expect(tag).toMatch(/^\d{4}_create_admin_session$/);
    expect(await relations()).toEqual([]);
    await t.migrate();
    expect(await relations()).toHaveLength(3);
    expect((await t.client.query('SELECT 1 FROM admin_session')).rows).toHaveLength(0);
  });
});
