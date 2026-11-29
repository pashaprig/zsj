import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  cookie: 'token' as string | undefined,
  readAdminCover: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'zsj_admin' && state.cookie ? { name, value: state.cookie } : undefined),
  }),
  headers: async () => ({
    get: (name: string) => ({ host: 'zoj.com.ua', 'sec-fetch-site': 'same-origin' })[name.toLowerCase()] ?? null,
  }),
}));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/modules/auth', () => ({
  SESSION_COOKIE_NAME: 'zsj_admin',
  checkSession: () =>
    state.cookie ? { kind: 'valid', session: { signedInAt: new Date(0), expiresAt: new Date(1) } } : { kind: 'missing' },
}));
vi.mock('@/modules/issues/server', () => ({ readAdminCover: state.readAdminCover }));

import { GET } from './[variant]/[size]/route';

const VARIANT = '0193a3c0-0000-7000-8000-000000000001';
const call = (variant: string, size: string) =>
  GET(new Request(`https://zoj.com.ua/admin/covers/${variant}/${size}`), {
    params: Promise.resolve({ variant, size }),
  });

beforeEach(() => {
  state.cookie = 'token';
  state.readAdminCover.mockReset();
});

describe('GET /admin/covers/{variant}/{size} (AC-07, AC-11, AC-12)', () => {
  it('serves any variant\'s copy, also unpublished, to a signed-in Admin, never cached', async () => {
    state.readAdminCover.mockResolvedValue({ bytes: Uint8Array.of(82, 73, 70, 70), version: 'v1' });
    const res = await call(VARIANT, 'thumb');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(Uint8Array.of(82, 73, 70, 70));
    expect(state.readAdminCover).toHaveBeenCalledWith(VARIANT, 'thumb');
  });

  it('answers 401 with no bytes without a session', async () => {
    state.cookie = undefined;
    const res = await call(VARIANT, 'thumb');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { code: 'unauthorized', message: 'Session ended' } });
    expect(state.readAdminCover).not.toHaveBeenCalled();
  });

  it.each([
    ['an unknown variant', VARIANT, 'thumb'],
    ['a bad size', VARIANT, 'original'],
    ['a missing file', VARIANT, 'full'],
  ])('answers 404 for %s', async (_n, variant, size) => {
    state.readAdminCover.mockResolvedValue(null);
    const res = await call(variant, size);
    expect(res.status).toBe(404);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: { code: 'not_found', message: 'Cover not found' } });
  });
});
