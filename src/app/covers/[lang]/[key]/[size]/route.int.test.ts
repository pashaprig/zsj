import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
/* eslint-disable no-restricted-imports -- the test binds the public archive to a test database itself */
import { createArchivePublic } from '@/modules/issues/infra/compose';
import { createDiskCoverStore } from '@/modules/issues/infra/disk-cover-store';
/* eslint-enable no-restricted-imports */
import { createTestDb } from '../../../../../../tests/helpers/db';
import { seedIssue } from '../../../../../../tests/helpers/seed-issues';

const state = vi.hoisted(() => ({ archive: null as null | { getPublicCover: (...a: never[]) => unknown } }));
vi.mock('@/modules/issues/server', () => ({
  getPublicCover: (...a: never[]) => state.archive!.getPublicCover(...a),
}));

import { GET } from './route';

const call = (lang: string, key: string, size: string, ifNoneMatch?: string) =>
  GET(
    new Request(`https://zsj.example/covers/${lang}/${key}/${size}`, {
      headers: ifNoneMatch ? { 'If-None-Match': ifNoneMatch } : {},
    }),
    { params: Promise.resolve({ lang, key, size }) },
  );

describe('GET /covers/{lang}/{key}/{size} (AC-07, AC-10, AC-11; ADR-0002)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let root: string;
  let store: ReturnType<typeof createDiskCoverStore>;
  let ru11: Awaited<ReturnType<typeof seedIssue>>;

  beforeAll(async () => {
    t = await createTestDb();
    root = await mkdtemp(path.join(tmpdir(), 'cover-route-'));
    store = createDiskCoverStore(root);
    state.archive = createArchivePublic(t.db, root) as never;
    ru11 = await seedIssue(t.db, { year: 2026, numbers: [11], variants: [{ language: 'ru', published: true }] });
    await store.write(ru11.variantIds.ru!, ru11.coverVersions.ru!, { full: Uint8Array.of(1, 1), thumb: Uint8Array.of(1, 2) });
    const ru12 = await seedIssue(t.db, { year: 2026, numbers: [12], variants: [{ language: 'ru', published: false }] });
    await store.write(ru12.variantIds.ru!, ru12.coverVersions.ru!, { full: Uint8Array.of(2, 1), thumb: Uint8Array.of(2, 2) });
  });
  afterAll(async () => {
    await t.close();
    await rm(root, { recursive: true, force: true });
  });

  it('serves a Published variant’s Cover, publicly cacheable for 60 s, with an ETag', async () => {
    const res = await call('ru', '2026-11', 'thumb');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(res.headers.get('cache-control')).toBe('public, max-age=60');
    expect(res.headers.get('etag')).toBe(`"${ru11.coverVersions.ru}"`);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(Uint8Array.of(1, 2));
  });

  it('answers 304 with no body when If-None-Match matches', async () => {
    const res = await call('ru', '2026-11', 'thumb', `"${ru11.coverVersions.ru}"`);
    expect(res.status).toBe(304);
    expect(res.headers.get('etag')).toBe(`"${ru11.coverVersions.ru}"`);
    expect(res.headers.get('cache-control')).toBe('public, max-age=60');
    expect((await res.arrayBuffer()).byteLength).toBe(0);
  });

  it('answers the identical 404 for unpublished, never-created, other-language, bad-size and bad-language addresses', async () => {
    const bodies = [];
    for (const [lang, key, size] of [
      ['ru', '2026-12', 'thumb'],
      ['ru', '2026-14', 'thumb'],
      ['uk', '2026-11', 'thumb'],
      ['ru', '2026-11', 'huge'],
      ['en', '2026-11', 'thumb'],
      ['ru', '2026-1', 'thumb'],
    ] as const) {
      const res = await call(lang, key, size);
      expect(res.status).toBe(404);
      expect(res.headers.get('etag')).toBeNull();
      bodies.push(await res.text());
    }
    expect(new Set(bodies).size).toBe(1);
    expect(JSON.parse(bodies[0]!)).toEqual({ error: { code: 'not_found', message: 'Cover not found' } });
  });

  it('a replaced Cover gets a new ETag and new bytes at the same address; the old ETag no longer matches', async () => {
    const { eq } = await import('drizzle-orm');
    const { issueVariant } = await import('@/shared/db/schema');
    const { newId } = await import('@/shared/ids');
    const oldTag = `"${ru11.coverVersions.ru}"`;
    const version = newId();
    await store.write(ru11.variantIds.ru!, version, { full: Uint8Array.of(9, 1), thumb: Uint8Array.of(9, 2) });
    await t.db.update(issueVariant).set({ coverVersion: version }).where(eq(issueVariant.id, ru11.variantIds.ru!));

    const res = await call('ru', '2026-11', 'thumb', oldTag);
    expect(res.status).toBe(200);
    expect(res.headers.get('etag')).toBe(`"${version}"`);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(Uint8Array.of(9, 2));
  });

  it('/covers stays outside locale routing', () => {
    const proxy = readFileSync(path.resolve(process.cwd(), 'src/proxy.ts'), 'utf8');
    expect(proxy).toMatch(/\(\?!api\|admin\|covers\|/);
  });
});
