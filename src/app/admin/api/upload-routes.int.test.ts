import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';

const state = vi.hoisted(() => ({
  cookie: 'token' as string | undefined,
  headers: new Map<string, string>(),
  valid: true,
  createIssue: vi.fn(),
  addVariant: vi.fn(),
  replaceCover: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'zsj_admin' && state.cookie ? { name, value: state.cookie } : undefined),
  }),
  headers: async () => ({ get: (name: string) => state.headers.get(name.toLowerCase()) ?? null }),
}));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/modules/auth', () => ({
  SESSION_COOKIE_NAME: 'zsj_admin',
  checkSession: () =>
    state.valid && state.cookie
      ? { kind: 'valid', session: { signedInAt: new Date(0), expiresAt: new Date(1) } }
      : { kind: 'missing' },
}));
vi.mock('@/modules/issues/server', () => ({
  createIssue: state.createIssue,
  addVariant: state.addVariant,
  replaceCover: state.replaceCover,
}));

import { POST as createRoute } from './issues/route';
import { POST as addRoute } from './issues/[key]/variants/[language]/route';
import { PUT as replaceRoute } from './variants/[variantId]/cover/route';

const ORIGIN = 'https://zoj.com.ua';
const MB = 1024 * 1024;
const VARIANT_ID = '0193a3c0-0000-7000-8000-000000000001';
const VERSION = '0193a3c0-0000-7000-8000-000000000002';

/** A multipart request whose body stream records whether anyone read it. */
function upload(url: string, form: FormData, opts: { method?: string; length?: number } = {}) {
  const probe = { read: false };
  const req = new Request(`${ORIGIN}${url}`, { method: opts.method ?? 'POST', body: form });
  if (opts.length !== undefined) req.headers.set('content-length', String(opts.length));
  const spied = new Proxy(req, {
    get(target, prop) {
      if (['formData', 'arrayBuffer', 'body', 'text', 'json', 'blob'].includes(prop as string))
        probe.read = true;
      const v = Reflect.get(target, prop, target);
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
  return { req: spied, probe };
}

const picture = () => new File([new Uint8Array([1, 2, 3])], 'cover.jpg', { type: 'image/jpeg' });

function createForm() {
  const f = new FormData();
  f.set('year', '2026');
  f.set('number', '7–8');
  f.append('languages[]', 'ru');
  f.append('languages[]', 'ru');
  f.set('cover_ru', picture());
  return f;
}
const coverForm = () => {
  const f = new FormData();
  f.set('cover', picture());
  return f;
};

const params = <T>(p: T) => ({ params: Promise.resolve(p) });
const storedVariant = {
  id: VARIANT_ID,
  issueId: 'issue',
  language: 'ru',
  coverVersion: VERSION,
  publishedAt: null,
};

beforeEach(() => {
  state.cookie = 'token';
  state.valid = true;
  state.headers = new Map([
    ['host', 'zoj.com.ua'],
    ['origin', ORIGIN],
  ]);
  for (const fn of [state.createIssue, state.addVariant, state.replaceCover]) fn.mockReset();
});

const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const SESSION_ENDED_BODY = { error: { code: 'unauthorized', message: 'Session ended' } };

describe('upload routes refuse before reading the body (AC-12, AC-13, ADR-0005)', () => {
  const calls = [
    ['create', () => upload('/admin/api/issues', createForm()), (r: Request) => createRoute(r)],
    [
      'add variant',
      () => upload('/admin/api/issues/2026-11/variants/uk', coverForm()),
      (r: Request) => addRoute(r, params({ key: '2026-11', language: 'uk' })),
    ],
    [
      'replace Cover',
      () => upload(`/admin/api/variants/${VARIANT_ID}/cover`, coverForm(), { method: 'PUT' }),
      (r: Request) => replaceRoute(r, params({ variantId: VARIANT_ID })),
    ],
  ] as const;

  it.each(calls)('%s: no session → 401, body never read, nothing kept', async (_n, make, call) => {
    state.cookie = undefined;
    const { req, probe } = make();
    expect(await json(await call(req))).toEqual({ status: 401, body: SESSION_ENDED_BODY });
    expect(probe.read).toBe(false);
    expect(state.createIssue.mock.calls.length + state.addVariant.mock.calls.length).toBe(0);
    expect(state.replaceCover).not.toHaveBeenCalled();
  });

  it.each(calls)('%s: a request from another site → 401, body never read', async (_n, make, call) => {
    state.headers.set('origin', 'https://evil.example');
    const { req, probe } = make();
    expect((await call(req)).status).toBe(401);
    expect(probe.read).toBe(false);
  });

  it.each(calls)('%s: declared body over 21 MB → 400 body_too_large, unread', async (_n, make, call) => {
    const { req: base } = make();
    const headers = new Headers(base.headers);
    headers.set('content-length', String(21 * MB + 1));
    const { req, probe } = make();
    const big = new Proxy(req, {
      get: (t, p) => (p === 'headers' ? headers : Reflect.get(t, p, t)),
    });
    expect(await json(await call(big))).toEqual({
      status: 400,
      body: {
        error: { code: 'validation_error', message: 'Body too large', details: { body: 'body_too_large' } },
      },
    });
    expect(probe.read).toBe(false);
  });

  it.each([
    ['a wrong boundary', 'multipart/form-data; boundary=x', true],
    ['a non-multipart content type', 'text/plain', true],
    ['a cut-off body sent in chunks', 'multipart/form-data; boundary=x', false],
  ])('%s → 400 malformed, nothing processed or logged as a failure', async (_n, type, withLength) => {
    const text = '--y\r\nContent-Disposition: form-data; name="year"\r\n\r\n2026';
    const bytes = new TextEncoder().encode(text);
    const headers: Record<string, string> = { 'content-type': type };
    if (withLength) headers['content-length'] = String(bytes.byteLength);
    const body = withLength
      ? bytes
      : new ReadableStream<Uint8Array>({
          start(c) {
            c.enqueue(bytes);
            c.close();
          },
        });
    const req = new Request(`${ORIGIN}/admin/api/issues`, { method: 'POST', headers, body, duplex: 'half' } as RequestInit);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(await json(await createRoute(req))).toEqual({
        status: 400,
        body: { error: { code: 'validation_error', message: 'Malformed body', details: { body: 'malformed' } } },
      });
      expect(errors).not.toHaveBeenCalled();
    } finally {
      errors.mockRestore();
    }
    expect(state.createIssue).not.toHaveBeenCalled();
  });

  it('refuses a chunked body over 21 MB while counting', async () => {
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent > 22) return controller.close();
        sent++;
        controller.enqueue(new Uint8Array(MB));
      },
    });
    const req = new Request(`${ORIGIN}/admin/api/variants/${VARIANT_ID}/cover`, {
      method: 'PUT',
      headers: { 'content-type': 'multipart/form-data; boundary=x' },
      body,
      duplex: 'half',
    } as RequestInit);
    expect(req.headers.get('content-length')).toBeNull();
    const res = await replaceRoute(req, params({ variantId: VARIANT_ID }));
    expect(res.status).toBe(400);
    expect(sent).toBeLessThanOrEqual(23);
    expect(state.replaceCover).not.toHaveBeenCalled();
  });
});

describe('POST /admin/api/issues (createIssue)', () => {
  it('201 with the created Issue in the contract shape; repeated languages count once', async () => {
    state.createIssue.mockResolvedValue({
      id: 'i',
      year: 2026,
      numberLow: 7,
      numberHigh: 8,
      variants: [storedVariant],
    });
    const res = await createRoute(upload('/admin/api/issues', createForm()).req);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await json(res)).toEqual({
      status: 201,
      body: {
        issue: {
          key: '2026-07-08',
          year: 2026,
          number_low: 7,
          number_high: 8,
          variants: [{ id: VARIANT_ID, language: 'ru', cover_version: VERSION, published_at: null }],
        },
      },
    });
    const input = state.createIssue.mock.calls[0]![0];
    expect(input).toMatchObject({ year: '2026', number: '7–8', languages: ['ru'] });
    expect(input.covers.ru).toEqual(new Uint8Array([1, 2, 3]));
    expect(input.covers.uk).toBeUndefined();
  });

  it('400 with every field and picture error', async () => {
    const details = {
      fields: [{ field: 'year', rule: 'year_range' }],
      covers: [{ language: 'ru', reason: 'unreadable' }],
    };
    state.createIssue.mockRejectedValue(new ValidationError('Invalid input', details));
    expect(await json(await createRoute(upload('/admin/api/issues', createForm()).req))).toEqual({
      status: 400,
      body: { error: { code: 'validation_error', message: 'Invalid input', details } },
    });
  });

  it('409 issue_exists naming the holder (AC-04)', async () => {
    state.createIssue.mockRejectedValue(
      new ConflictError('This Issue already exists', { reason: 'issue_exists', holder_key: '2026-08' }),
    );
    const { status, body } = await json(await createRoute(upload('/admin/api/issues', createForm()).req));
    expect(status).toBe(409);
    expect(body.error).toMatchObject({
      code: 'conflict',
      details: { reason: 'issue_exists', holder_key: '2026-08' },
    });
  });

  it('500 without a stack trace or file name on an unexpected failure', async () => {
    state.createIssue.mockRejectedValue(new Error('vips: cover.jpg exploded at /srv/covers'));
    expect(await json(await createRoute(upload('/admin/api/issues', createForm()).req))).toEqual({
      status: 500,
      body: { error: { code: 'internal_error', message: 'Internal error' } },
    });
  });
});

describe('POST /admin/api/issues/{key}/variants/{language} (addVariant)', () => {
  it('201 with the issue key and the variant', async () => {
    state.addVariant.mockResolvedValue({
      key: { year: 2026, low: 11, high: 11 },
      variant: { ...storedVariant, language: 'uk' },
    });
    const res = await addRoute(
      upload('/admin/api/issues/2026-11/variants/uk', coverForm()).req,
      params({ key: '2026-11', language: 'uk' }),
    );
    expect(await json(res)).toEqual({
      status: 201,
      body: {
        issue_key: '2026-11',
        variant: { id: VARIANT_ID, language: 'uk', cover_version: VERSION, published_at: null },
      },
    });
    expect(state.addVariant.mock.calls[0]![0]).toMatchObject({ key: '2026-11', language: 'uk' });
  });

  it('409 language_taken with the existing variant id (AC-06), 404 for a gone Issue', async () => {
    state.addVariant.mockRejectedValueOnce(
      new ConflictError('taken', { reason: 'language_taken', variant_id: VARIANT_ID }),
    );
    const res = await addRoute(
      upload('/admin/api/issues/2026-11/variants/ru', coverForm()).req,
      params({ key: '2026-11', language: 'ru' }),
    );
    expect((await json(res)).body.error.details).toEqual({
      reason: 'language_taken',
      variant_id: VARIANT_ID,
    });

    state.addVariant.mockRejectedValueOnce(new NotFoundError('The Issue no longer exists'));
    const gone = await addRoute(
      upload('/admin/api/issues/2026-12/variants/uk', coverForm()).req,
      params({ key: '2026-12', language: 'uk' }),
    );
    expect(gone.status).toBe(404);
  });
});

describe('PUT /admin/api/variants/{variantId}/cover (replaceCover)', () => {
  it('200 with the variant and its new version', async () => {
    state.replaceCover.mockResolvedValue({ ...storedVariant, publishedAt: new Date('2026-11-01T00:00:00Z') });
    const res = await replaceRoute(
      upload(`/admin/api/variants/${VARIANT_ID}/cover`, coverForm(), { method: 'PUT' }).req,
      params({ variantId: VARIANT_ID }),
    );
    expect(await json(res)).toEqual({
      status: 200,
      body: {
        variant: {
          id: VARIANT_ID,
          language: 'ru',
          cover_version: VERSION,
          published_at: '2026-11-01T00:00:00.000Z',
        },
      },
    });
    expect(state.replaceCover.mock.calls[0]![0]).toMatchObject({ variantId: VARIANT_ID });
  });

  it('404 when the variant is gone; a missing picture is passed on as undefined', async () => {
    state.replaceCover.mockRejectedValue(new NotFoundError('The variant no longer exists'));
    const res = await replaceRoute(
      upload(`/admin/api/variants/${VARIANT_ID}/cover`, new FormData(), { method: 'PUT' }).req,
      params({ variantId: VARIANT_ID }),
    );
    expect(res.status).toBe(404);
    expect(state.replaceCover.mock.calls[0]![0].cover).toBeUndefined();
  });
});
