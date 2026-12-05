import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newId } from '@/shared/ids';
import { createTestDb } from '../../../../tests/helpers/db';
import { seedIssue } from '../../../../tests/helpers/seed-issues';
import { createCoverFiles } from './cover-files';
import { createDiskCoverStore } from './disk-cover-store';
import { issueVariant } from './schema';

const copies = (tag: number) => ({ full: Uint8Array.of(tag, 1), thumb: Uint8Array.of(tag, 2) });

describe('CoverFiles over issue_variant + the disk Cover store (AC-10, AC-07)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let root: string;
  let store: ReturnType<typeof createDiskCoverStore>;
  let files: ReturnType<typeof createCoverFiles>;

  beforeAll(async () => {
    t = await createTestDb();
    root = await mkdtemp(path.join(tmpdir(), 'cover-files-'));
    store = createDiskCoverStore(root);
    files = createCoverFiles(t.db, store);
  });
  afterAll(async () => {
    await t.close();
    await rm(root, { recursive: true, force: true });
  });

  it('reads a Published variant’s Cover by language and key, and its version is cover_version', async () => {
    const s = await seedIssue(t.db, { year: 2026, numbers: [7, 8], variants: [{ language: 'ru', published: true }] });
    await store.write(s.variantIds.ru!, s.coverVersions.ru!, copies(5));
    const key = { year: 2026, low: 7, high: 8 };

    expect(await files.version('ru', key, 'full')).toBe(s.coverVersions.ru);
    expect(await files.read('ru', key, 'full')).toEqual(Uint8Array.of(5, 1));
    expect(await files.read('ru', key, 'thumb')).toEqual(Uint8Array.of(5, 2));
  });

  it('gives a new version tag and the new picture after the Cover is replaced', async () => {
    const s = await seedIssue(t.db, { year: 2026, numbers: [9], variants: [{ language: 'uk', published: true }] });
    const key = { year: 2026, low: 9, high: 9 };
    const variantId = s.variantIds.uk!;
    await store.write(variantId, s.coverVersions.uk!, copies(1));
    const before = await files.version('uk', key, 'thumb');

    const next = newId();
    await store.write(variantId, next, copies(2));
    await t.db.update(issueVariant).set({ coverVersion: next }).where(eq(issueVariant.id, variantId));
    await store.removeVersion(variantId, s.coverVersions.uk!);

    const after = await files.version('uk', key, 'thumb');
    expect(after).toBe(next);
    expect(after).not.toBe(before);
    expect(await files.read('uk', key, 'thumb')).toEqual(Uint8Array.of(2, 2));
  });

  it('answers null for an unpublished variant, exactly as for a missing one', async () => {
    const s = await seedIssue(t.db, {
      year: 2026,
      numbers: [12],
      variants: [
        { language: 'ru', published: false },
        { language: 'uk', published: true },
      ],
    });
    await store.write(s.variantIds.ru!, s.coverVersions.ru!, copies(3));
    const key = { year: 2026, low: 12, high: 12 };

    expect(await files.version('ru', key, 'full')).toBeNull();
    expect(await files.read('ru', key, 'full')).toBeNull();
    // never created at all
    expect(await files.version('ru', { year: 2020, low: 1, high: 1 }, 'full')).toBeNull();
    expect(await files.read('ru', { year: 2020, low: 1, high: 1 }, 'full')).toBeNull();
  });

  it('answers null when the key matches only one number of a double issue', async () => {
    expect(await files.version('ru', { year: 2026, low: 8, high: 8 }, 'full')).toBeNull();
    expect(await files.version('ru', { year: 2026, low: 7, high: 7 }, 'full')).toBeNull();
  });

  it('answers null when a Published variant’s file is missing', async () => {
    await seedIssue(t.db, { year: 2025, numbers: [4], variants: [{ language: 'ru', published: true }] });
    const key = { year: 2025, low: 4, high: 4 };
    expect(await files.version('ru', key, 'full')).toBeNull();
    expect(await files.read('ru', key, 'full')).toBeNull();
  });
});
