import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotFoundError } from '@/shared/errors';
import { createTestDb } from '../../../../tests/helpers/db';
import { seedArticles } from '../../../../tests/helpers/seed-articles';
import { seedIssue } from '../../../../tests/helpers/seed-issues';
import { createArchivePublic } from './compose';
import { createDiskCoverStore } from './disk-cover-store';

describe('the archive use cases bound to infra (T7 wiring)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let root: string;
  let archive: ReturnType<typeof createArchivePublic>;

  beforeAll(async () => {
    t = await createTestDb();
    root = await mkdtemp(path.join(tmpdir(), 'archive-public-'));
    archive = createArchivePublic(t.db, root);
    const s = await seedIssue(t.db, {
      year: 2026,
      numbers: [11],
      variants: [{ language: 'ru', published: true }],
    });
    await seedArticles(t.db, {
      variantId: s.variantIds.ru!,
      language: 'ru',
      articles: [{ title: 'Test article 1' }],
    });
    await createDiskCoverStore(root).write(s.variantIds.ru!, s.coverVersions.ru!, {
      full: Uint8Array.of(1),
      thumb: Uint8Array.of(2),
    });
  });
  afterAll(async () => {
    await t.close();
    await rm(root, { recursive: true, force: true });
  });

  it('serves the year, the root, the Issue page and the Cover from the database and COVERS_DIR', async () => {
    const now = new Date('2026-12-05T00:00:00Z');
    expect((await archive.listArchiveYear('ru', '2026', now)).tiles.map((x) => x.label)).toEqual([
      '№11, 2026',
    ]);
    expect(await archive.resolveArchiveYear('ru', undefined, now)).toEqual({ kind: 'year', year: 2026 });
    const page = await archive.getIssuePage('ru', '2026-11');
    expect(page.articles.map((a) => a.title)).toEqual(['Test article 1']);
    const cover = await archive.getPublicCover('ru', '2026-11', 'thumb');
    expect(cover.kind === 'file' && [...cover.bytes]).toEqual([2]);
  });

  it('keeps an unpublished or other-language address not found', async () => {
    await expect(archive.getIssuePage('uk', '2026-11')).rejects.toBeInstanceOf(NotFoundError);
    await expect(archive.getPublicCover('uk', '2026-11', 'thumb')).rejects.toBeInstanceOf(NotFoundError);
  });
});
