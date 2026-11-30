import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb } from './helpers/db';
import { seedIssue } from './helpers/seed-issues';
import { smallPage } from './fixtures/covers';

/**
 * issue-create end to end over real infra (PGlite, a temporary COVERS_DIR, the real sharp): only the
 * cookie / header reads and the session check are stubbed.
 * AC-12: no Issue action without a valid Admin session keeps anything. AC-11: nothing is public before
 * publishing — a created variant is unpublished and its Cover is reachable only through the guarded route.
 */
const h = vi.hoisted(() => ({
  session: 'valid' as 'valid' | 'missing' | 'expired',
  admin: undefined as unknown as ReturnType<
    typeof import('@/modules/issues/infra/compose').createIssuesAdmin
  >,
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === 'zsj_admin' && h.session !== 'missing' ? { name, value: 'cookie' } : undefined,
  }),
  headers: async () => ({
    get: (name: string) =>
      ({ host: 'zoj.com.ua', origin: 'https://zoj.com.ua' })[name.toLowerCase() as 'host'] ?? null,
  }),
}));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url });
  },
  notFound: () => {
    throw Object.assign(new Error('NEXT_NOT_FOUND'), { notFound: true });
  },
  useRouter: () => ({ push: () => {} }),
}));
vi.mock('@/modules/auth', () => ({
  SESSION_COOKIE_NAME: 'zsj_admin',
  checkSession: () =>
    h.session === 'valid'
      ? { kind: 'valid', session: { signedInAt: new Date(0), expiresAt: new Date(1) } }
      : { kind: h.session === 'expired' ? 'expired' : 'missing' },
}));
vi.mock('@/modules/issues/server', () => ({
  createIssue: (i: never) => h.admin.createIssue(i),
  addVariant: (i: never) => h.admin.addVariant(i),
  replaceCover: (i: never) => h.admin.replaceCover(i),
  deleteVariant: (id: string) => h.admin.deleteVariant(id),
  listIssues: (y?: number) => h.admin.listIssues(y),
  readAdminCover: (id: string, size: string) => h.admin.readAdminCover(id, size),
}));

// eslint-disable-next-line no-restricted-imports -- the test composes the real infra itself
import { createIssuesAdmin } from '@/modules/issues/infra/compose';
import { POST as createRoute } from '@/app/admin/api/issues/route';
import { POST as addRoute } from '@/app/admin/api/issues/[key]/variants/[language]/route';
import { PUT as replaceRoute } from '@/app/admin/api/variants/[variantId]/cover/route';
import { GET as coverRoute } from '@/app/admin/covers/[variant]/[size]/route';
import { deleteVariantAction } from '@/app/admin/issues/[key]/[lang]/delete/actions';
import IssuesPage from '@/app/admin/issues/page';

const ORIGIN = 'https://zoj.com.ua';
let t: Awaited<ReturnType<typeof createTestDb>>;
let coversDir: string;
let picture: Uint8Array;
let seeded: Awaited<ReturnType<typeof seedIssue>>;

const counts = async () => {
  const q = async (table: string) =>
    (await t.client.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`)).rows[0]!.n;
  return { issue: await q('issue'), number: await q('issue_number'), variant: await q('issue_variant') };
};
const listing = async (): Promise<string[]> => {
  const out: string[] = [];
  for (const d of await readdir(coversDir))
    out.push(d, ...(await readdir(path.join(coversDir, d))).map((f) => `${d}/${f}`));
  return out.sort();
};
const multipart = (
  url: string,
  fields: Record<string, string>,
  files: Record<string, Uint8Array>,
  method = 'POST',
) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  for (const [k, v] of Object.entries(files)) form.set(k, new File([new Uint8Array(v)], 'cover.png'));
  return new Request(`${ORIGIN}${url}`, { method, body: form });
};
const params = <T>(p: T) => ({ params: Promise.resolve(p) });

beforeAll(async () => {
  t = await createTestDb();
  coversDir = await mkdtemp(path.join(tmpdir(), 'covers-'));
  h.admin = createIssuesAdmin({ db: t.db, coversDir, log: { event: () => {} } });
  picture = new Uint8Array(await smallPage());
  seeded = await seedIssue(t.db, { year: 2025, numbers: [4], variants: [{ language: 'ru' }] });
  await h.admin.replaceCover({ variantId: seeded.variantIds.ru!, cover: picture }); // a Cover on disk
});
afterAll(async () => {
  await t.close();
  await rm(coversDir, { recursive: true, force: true });
});
beforeEach(() => {
  h.session = 'valid';
});

describe('AC-12 — no Issue action without a valid Admin session keeps anything', () => {
  const variantId = () => seeded.variantIds.ru!;
  const actions: [string, () => Promise<unknown>][] = [
    [
      'create',
      () =>
        createRoute(
          multipart(
            '/admin/api/issues',
            { year: '2026', number: '1', 'languages[]': 'uk' },
            { cover_uk: picture },
          ),
        ),
    ],
    [
      'add variant',
      () =>
        addRoute(
          multipart('/admin/api/issues/2025-04/variants/uk', {}, { cover: picture }),
          params({ key: '2025-04', language: 'uk' }),
        ),
    ],
    [
      'replace Cover',
      () =>
        replaceRoute(
          multipart(`/admin/api/variants/${variantId()}/cover`, {}, { cover: picture }, 'PUT'),
          params({ variantId: variantId() }),
        ),
    ],
    [
      'Admin Cover',
      () =>
        coverRoute(
          new Request(`${ORIGIN}/admin/covers/${variantId()}/thumb`),
          params({ variant: variantId(), size: 'thumb' }),
        ),
    ],
    [
      'delete',
      () => {
        const fd = new FormData();
        fd.set('variantId', variantId());
        return deleteVariantAction(undefined, fd);
      },
    ],
    ['list page', () => IssuesPage({ searchParams: Promise.resolve({}) }).catch((e: unknown) => e)],
  ];

  for (const session of ['missing', 'expired'] as const) {
    it.each(actions)(
      `%s with a ${session} session: refused, database and COVERS_DIR unchanged`,
      async (_n, run) => {
        const [before, files] = [await counts(), await listing()];
        h.session = session;
        const result = await run();
        if (result instanceof Response) expect(result.status).toBe(401);
        else if (typeof result === 'string') expect(result).toBe('session_ended');
        else expect(result).toMatchObject({ url: expect.stringContaining('/admin/sign-in') });
        h.session = 'valid';
        expect(await counts()).toEqual(before);
        expect(await listing()).toEqual(files);
      },
    );
  }
});

describe('AC-11 — nothing public before publishing', () => {
  it('a created variant is unpublished and its Cover opens only through the guarded Admin route', async () => {
    const res = await createRoute(
      multipart(
        '/admin/api/issues',
        { year: '2026', number: '11', 'languages[]': 'ru' },
        { cover_ru: picture },
      ),
    );
    expect(res.status).toBe(201);
    const { issue } = (await res.json()) as {
      issue: { variants: { id: string; published_at: string | null }[] };
    };
    const id = issue.variants[0]!.id;
    expect(issue.variants[0]!.published_at).toBeNull();
    const row = await t.client.query('SELECT 1 FROM issue_variant WHERE id = $1 AND published_at IS NULL', [
      id,
    ]);
    expect(row.rows).toHaveLength(1);

    const signedIn = await coverRoute(
      new Request(`${ORIGIN}/admin/covers/${id}/thumb`),
      params({ variant: id, size: 'thumb' }),
    );
    expect(signedIn.status).toBe(200);
    expect(signedIn.headers.get('cache-control')).toBe('no-store');

    h.session = 'missing';
    const anonymous = await coverRoute(
      new Request(`${ORIGIN}/admin/covers/${id}/thumb`),
      params({ variant: id, size: 'thumb' }),
    );
    expect(anonymous.status).toBe(401);
    expect((await anonymous.arrayBuffer()).byteLength).toBeLessThan(200);
  });
});
