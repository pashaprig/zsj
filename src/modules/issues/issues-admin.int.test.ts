import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotFoundError, ValidationError } from '@/shared/errors';
import { newId } from '@/shared/ids';
import { createTestDb } from '../../../tests/helpers/db';
import { smallPage } from '../../../tests/fixtures/covers';
import * as publicApi from './server';
import { createIssuesAdmin } from './infra/compose';

/** The Admin use cases wired to PGlite, a temporary COVERS_DIR and the real sharp (AC-01, AC-10b). */
describe('issues Admin API composed over real infra', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let coversDir: string;
  let admin: ReturnType<typeof createIssuesAdmin>;
  const events: { name: string; fields: Record<string, unknown> }[] = [];

  beforeAll(async () => {
    t = await createTestDb();
    coversDir = await mkdtemp(path.join(tmpdir(), 'covers-'));
    admin = createIssuesAdmin({
      db: t.db,
      coversDir,
      log: { event: (name, fields = {}) => events.push({ name, fields }) },
    });
  });
  afterAll(async () => {
    await t.close();
    await rm(coversDir, { recursive: true, force: true });
  });

  it('creates an Issue and finds it in the list with its thumbnail readable (AC-01)', async () => {
    const cover = new Uint8Array(await smallPage());
    const created = await admin.createIssue({ year: '2026', number: '11', languages: ['ru'], covers: { ru: cover } });
    const list = await admin.listIssues();
    expect(list.openYear).toBe(2026);
    expect(list.issues).toEqual([
      {
        key: '2026-11',
        label: '№11, 2026',
        variants: {
          uk: { state: 'none' },
          ru: { state: 'no_articles', variantId: created.variants[0]!.id, coverVersion: created.variants[0]!.coverVersion },
        },
      },
    ]);
    const thumb = await admin.readAdminCover(created.variants[0]!.id, 'thumb');
    expect(thumb).not.toBeNull();
    expect((await sharp(thumb!.bytes).metadata()).format).toBe('webp');
    expect(thumb!.version).toBe(created.variants[0]!.coverVersion);

    const names = events.map((e) => e.name);
    expect(names).toContain('issues.cover.processed');
    expect(events.find((e) => e.name === 'issues.issue.created')!.fields).toEqual({
      issue_key: '2026-11',
      languages: 'ru',
    });
  });

  it('adds, replaces and deletes through the composed API, logging each event', async () => {
    const cover = new Uint8Array(await smallPage());
    const added = await admin.addVariant({ key: '2026-11', language: 'uk', cover });
    const replaced = await admin.replaceCover({ variantId: added.variant.id, cover });
    expect(replaced.coverVersion).not.toBe(added.variant.coverVersion);
    expect(await admin.deleteVariant(added.variant.id)).toEqual({ issueDeleted: false });
    expect(await readdir(coversDir)).not.toContain(added.variant.id);
    const names = events.map((e) => e.name);
    expect(names).toEqual(expect.arrayContaining(['issues.variant.added', 'issues.variant.deleted']));
    expect(events.find((e) => e.name === 'issues.variant.deleted')!.fields).toEqual({
      issue_key: '2026-11',
      language: 'uk',
    });
  });

  it('logs a rejected picture by its reason only', async () => {
    await expect(
      admin.createIssue({ year: '2026', number: '12', languages: ['uk'], covers: { uk: Uint8Array.from([1, 2, 3]) } }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(events.at(-1)).toEqual({ name: 'issues.cover.rejected', fields: { reason: 'unsupported_type' } });
  });

  it('answers the Admin Cover read with null for an unknown variant or size', async () => {
    expect(await admin.readAdminCover(newId(), 'thumb')).toBeNull();
    expect(await admin.readAdminCover('not-a-uuid', 'full')).toBeNull();
    const [row] = (await admin.listIssues()).issues;
    const ru = row!.variants.ru;
    expect(ru.state).toBe('no_articles');
    expect(await admin.readAdminCover(ru.state === 'none' ? '' : ru.variantId, 'huge')).toBeNull();
  });

  it('withLockedVariant refuses the old id after a delete and a recreate (AC-10b)', async () => {
    const cover = new Uint8Array(await smallPage());
    const first = await admin.createIssue({ year: '2025', number: '3', languages: ['uk'], covers: { uk: cover } });
    await admin.deleteVariant(first.variants[0]!.id);
    await admin.createIssue({ year: '2025', number: '3', languages: ['uk'], covers: { uk: cover } });
    await expect(admin.withLockedVariant(first.variants[0]!.id, async () => 'published')).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('the startup sweep removes an orphan variant folder and keeps the live Covers', async () => {
    const orphan = newId();
    await mkdir(path.join(coversDir, orphan));
    await writeFile(path.join(coversDir, orphan, `${newId()}-full.webp`), 'x');
    expect(await admin.sweepCovers()).toBe(1);
    const left = await readdir(coversDir);
    expect(left).not.toContain(orphan);
    expect(left.length).toBeGreaterThan(0);
    expect(events.at(-1)).toEqual({ name: 'issues.cover.sweep', fields: { removed: 1 } });
  });

  it('the startup sweep against a database with no variants removes nothing and says so', async () => {
    const empty = await createTestDb();
    const seen: string[] = [];
    try {
      const other = createIssuesAdmin({ db: empty.db, coversDir, log: { event: (name) => seen.push(name) } });
      const before = (await readdir(coversDir)).sort();
      expect(before.length).toBeGreaterThan(0);
      expect(await other.sweepCovers()).toBe(0);
      expect((await readdir(coversDir)).sort()).toEqual(before);
      expect(seen).toEqual(['issues.cover.sweep.skipped']);
    } finally {
      await empty.close();
    }
  });

  it('exports the Admin use cases, the publish lock helper and the sweep from the public API', () => {
    for (const name of [
      'createIssue',
      'addVariant',
      'replaceCover',
      'deleteVariant',
      'listIssues',
      'readAdminCover',
      'withLockedVariant',
      'sweepCovers',
    ]) {
      expect(typeof (publicApi as Record<string, unknown>)[name]).toBe('function');
    }
  });
});
