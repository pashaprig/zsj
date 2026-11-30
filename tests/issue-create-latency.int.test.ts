import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestDb } from './helpers/db';
import { seedIssueScale } from './helpers/seed-issues';

/**
 * spec §6 latency targets, measured on PGlite + the real sharp: create with a ~10 MB Cover ≤ 5 s, and the
 * list of Issues (read + render of SCR-01) with 600 Issues ≤ 1 s. Timings are printed; a slow runner must
 * be flagged, never answered by silently raising the thresholds.
 */
const h = vi.hoisted(() => ({
  admin: undefined as unknown as ReturnType<
    typeof import('@/modules/issues/infra/compose').createIssuesAdmin
  >,
}));
vi.mock('../src/app/admin/_lib/guard', () => ({
  requireAdminPage: async () => ({ signedInAt: new Date(0), expiresAt: new Date(1) }),
}));
vi.mock('@/modules/issues/server', () => ({ listIssues: (y?: number) => h.admin.listIssues(y) }));

// eslint-disable-next-line no-restricted-imports -- the test composes the real infra itself
import { createIssuesAdmin } from '@/modules/issues/infra/compose';
import { COVER_MAX_BYTES } from '@/modules/issues';
import IssuesPage from '@/app/admin/issues/page';

let t: Awaited<ReturnType<typeof createTestDb>>;
let coversDir: string;

beforeAll(async () => {
  t = await createTestDb();
  coversDir = await mkdtemp(path.join(tmpdir(), 'covers-'));
  h.admin = createIssuesAdmin({ db: t.db, coversDir, log: { event: () => {} } });
});
afterAll(async () => {
  await t.close();
  await rm(coversDir, { recursive: true, force: true });
});

describe('spec §6 latency', () => {
  it('creates an Issue with a ~10 MB Cover within 5 s', async () => {
    const cover = new Uint8Array(
      await sharp({
        create: {
          width: 1800,
          height: 1900,
          channels: 3,
          background: '#888',
          noise: { type: 'gaussian', mean: 128, sigma: 80 },
        },
      })
        .png({ compressionLevel: 0 })
        .toBuffer(),
    );
    expect(cover.byteLength).toBeGreaterThan(9 * 1024 * 1024);
    expect(cover.byteLength).toBeLessThanOrEqual(COVER_MAX_BYTES);

    const started = performance.now();
    await h.admin.createIssue({ year: '2027', number: '24', languages: ['uk'], covers: { uk: cover } });
    const ms = performance.now() - started;
    console.log(
      `create with a ${(cover.byteLength / 1024 / 1024).toFixed(1)} MB Cover: ${Math.round(ms)} ms`,
    );
    expect(ms).toBeLessThanOrEqual(5000);
  });

  it('lists and renders SCR-01 with 600 Issues within 1 s', async () => {
    await seedIssueScale(t.db);
    const started = performance.now();
    const html = renderToStaticMarkup(await IssuesPage({ searchParams: Promise.resolve({ year: '2020' }) }));
    const ms = performance.now() - started;
    console.log(`list of Issues (600 seeded, 2020 open): ${Math.round(ms)} ms`);
    expect(html).toContain('№24, 2020');
    expect(ms).toBeLessThanOrEqual(1000);
  });
});
