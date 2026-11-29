import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  headers: new Map<string, string>(),
  check: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (name === 'zsj_admin' && state.cookie ? { name, value: state.cookie } : undefined) }),
  headers: async () => ({ get: (name: string) => state.headers.get(name.toLowerCase()) ?? null }),
}));

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url });
  },
}));

vi.mock('@/modules/auth', () => ({
  SESSION_COOKIE_NAME: 'zsj_admin',
  checkSession: state.check,
}));

import {
  SESSION_ENDED,
  adminAction,
  adminRoute,
  refuseRoute,
  requireAdminAction,
  requireAdminPage,
  requireSameOrigin,
} from './guard';

const VALID = { kind: 'valid', session: { signedInAt: new Date(0), expiresAt: new Date(1) } } as const;

async function redirectOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as { url: string }).url;
  }
  throw new Error('expected a redirect');
}

beforeEach(() => {
  state.cookie = undefined;
  state.headers = new Map([['host', 'zoj.com.ua']]);
  state.check.mockReset();
});

describe('requireAdminPage (AC-04)', () => {
  it('returns the session for a valid cookie', async () => {
    state.cookie = 'tok.1';
    state.check.mockReturnValue(VALID);
    await expect(requireAdminPage('/admin/issues')).resolves.toEqual(VALID.session);
    expect(state.check).toHaveBeenCalledWith('tok.1');
  });

  it.each(['none', 'unavailable'])('redirects to the sign-in form with next for %s', async (kind) => {
    state.check.mockReturnValue({ kind });
    expect(await redirectOf(requireAdminPage('/admin/issues/new'))).toBe('/admin/sign-in?next=%2Fadmin%2Fissues%2Fnew');
  });

  it('adds expired=1 for an expired session', async () => {
    state.check.mockReturnValue({ kind: 'expired' });
    expect(await redirectOf(requireAdminPage('/admin'))).toBe('/admin/sign-in?next=%2Fadmin&expired=1');
  });
});

describe('requireSameOrigin (cross-site forgery)', () => {
  it('passes a same-origin request', async () => {
    state.headers.set('origin', 'https://zoj.com.ua');
    state.headers.set('sec-fetch-site', 'same-origin');
    expect(await requireSameOrigin()).toBe(true);
  });

  it('passes a request with neither Origin nor Sec-Fetch-Site (a script — the session check decides)', async () => {
    expect(await requireSameOrigin()).toBe(true);
  });

  it.each([
    [{ origin: 'https://evil.example' }],
    [{ origin: 'null' }],
    [{ 'sec-fetch-site': 'cross-site' }],
    [{ origin: 'https://zoj.com.ua', 'sec-fetch-site': 'same-site' }],
  ])('refuses %o', async (h) => {
    for (const [k, v] of Object.entries(h)) state.headers.set(k, v);
    expect(await requireSameOrigin()).toBe(false);
  });
});

describe('requireAdminAction (AC-05)', () => {
  it('returns the session for a valid same-origin call', async () => {
    state.cookie = 'tok.1';
    state.headers.set('origin', 'https://zoj.com.ua');
    state.check.mockReturnValue(VALID);
    await expect(requireAdminAction()).resolves.toEqual(VALID.session);
  });

  it('refuses a cross-site call without checking the session', async () => {
    state.cookie = 'tok.1';
    state.headers.set('origin', 'https://evil.example');
    state.check.mockReturnValue(VALID);
    await expect(requireAdminAction()).resolves.toBe(SESSION_ENDED);
    expect(state.check).not.toHaveBeenCalled();
  });

  it.each(['none', 'expired', 'unavailable'])('gives the same refusal for %s', async (kind) => {
    state.check.mockReturnValue({ kind });
    await expect(requireAdminAction()).resolves.toBe(SESSION_ENDED);
    expect(SESSION_ENDED).toBe('session_ended');
  });
});

describe('refuseRoute', () => {
  it('answers 401 with the fixed envelope', async () => {
    const res = refuseRoute();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { code: 'unauthorized', message: 'Session ended' } });
  });
});

describe('adminAction / adminRoute — the body never runs without a session (AC-12, ADR-0002)', () => {
  it.each(['none', 'expired', 'unavailable'])('adminAction returns SESSION_ENDED for %s without calling the body', async (kind) => {
    state.check.mockReturnValue({ kind });
    const body = vi.fn(async () => 'written');
    expect(await adminAction(body)).toBe(SESSION_ENDED);
    expect(body).not.toHaveBeenCalled();
  });

  it('adminAction refuses a cross-site request even with a valid cookie', async () => {
    state.cookie = 'tok.1';
    state.check.mockReturnValue(VALID);
    state.headers.set('origin', 'https://evil.example');
    const body = vi.fn(async () => 'written');
    expect(await adminAction(body)).toBe(SESSION_ENDED);
    expect(body).not.toHaveBeenCalled();
  });

  it('adminAction runs the body with the session and returns its result', async () => {
    state.check.mockReturnValue(VALID);
    expect(await adminAction(async (session) => session)).toEqual(VALID.session);
  });

  it('adminRoute answers 401 with the fixed envelope without calling the body', async () => {
    state.check.mockReturnValue({ kind: 'none' });
    const body = vi.fn(async () => new Response('secret'));
    const res = await adminRoute(body);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(await refuseRoute().json());
    expect(body).not.toHaveBeenCalled();
  });

  it('adminRoute returns the response of the body for a valid session', async () => {
    state.check.mockReturnValue(VALID);
    const res = await adminRoute(async () => new Response('ok', { status: 201 }));
    expect(res.status).toBe(201);
  });
});
