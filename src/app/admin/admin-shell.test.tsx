import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  cookie: 'tok.1' as string | undefined,
  check: { kind: 'none' } as { kind: string; session?: unknown },
  sameOrigin: true,
  signOut: vi.fn(),
  deleteCookie: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (n === 'zsj_admin' && state.cookie ? { name: n, value: state.cookie } : undefined),
    delete: state.deleteCookie,
    set: vi.fn(),
  }),
  headers: async () => ({ get: () => null }),
}));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url });
  },
  notFound: () => {
    throw Object.assign(new Error('NEXT_NOT_FOUND'), { notFound: true });
  },
}));
vi.mock('@/modules/auth', () => ({
  SESSION_COOKIE_NAME: 'zsj_admin',
  checkSession: () => state.check,
  signOut: state.signOut,
  signIn: vi.fn(),
}));
vi.mock('@/shared/env', () => ({ getEnv: () => ({ NODE_ENV: 'test' }) }));
vi.mock('./_lib/guard', async (orig) => ({
  ...(await orig<typeof import('./_lib/guard')>()),
  requireSameOrigin: async () => state.sameOrigin,
}));

import AdminLayout from './layout';
import AdminHomePage from './page';
import MissingAdminPage from './[...missing]/page';
import AdminNotFound from './not-found';
import { signOutAction } from './sign-in/actions';

const VALID = { kind: 'valid', session: { signedInAt: new Date(0), expiresAt: new Date(1) } };
const caught = (p: Promise<unknown>) => p.then(() => undefined, (e: unknown) => e as { url?: string; notFound?: boolean });

beforeEach(() => {
  state.cookie = 'tok.1';
  state.check = { kind: 'none' };
  state.sameOrigin = true;
  state.signOut.mockReset();
  state.deleteCookie.mockReset();
});

describe('Admin layout + AdminSessionBar', () => {
  it('shows «Ви увійшли» and «Вийти» (a sign-out form) for a valid session', async () => {
    state.check = VALID;
    const html = renderToStaticMarkup(await AdminLayout({ children: <p>content</p> }));
    expect(html).toContain('lang="uk"');
    expect(html).toContain('ЗСЖ · Адмінка');
    expect(html).toContain('Ви увійшли');
    expect(html).toMatch(/<form[^>]*>.*<button[^>]*type="submit"[^>]*>Вийти<\/button>.*<\/form>/s);
    expect(html).toContain('content');
  });

  it.each(['none', 'expired', 'unavailable'])('renders no session bar for %s (never on SCR-01)', async (kind) => {
    state.check = { kind };
    const html = renderToStaticMarkup(await AdminLayout({ children: <p>content</p> }));
    expect(html).not.toContain('Вийти');
    expect(html).not.toContain('Ви увійшли');
  });
});

describe('SCR-02 start page (AC-08)', () => {
  it('opens for a valid session without asking for the password', async () => {
    state.check = VALID;
    expect(renderToStaticMarkup(await AdminHomePage())).toContain('<h1');
  });

  it('redirects a Visitor to the sign-in form', async () => {
    expect((await caught(AdminHomePage()))?.url).toBe('/admin/sign-in?next=%2Fadmin');
  });
});

describe('Unknown Admin address (AC-04)', () => {
  const params = (missing: string[]) => ({ params: Promise.resolve({ missing }) });

  it('sends a Visitor to the sign-in form with next — never a 404', async () => {
    const err = await caught(MissingAdminPage(params(['does-not-exist'])));
    expect(err?.url).toBe('/admin/sign-in?next=%2Fadmin%2Fdoes-not-exist');
  });

  it('gives a valid session the Admin «page not found»', async () => {
    state.check = VALID;
    expect((await caught(MissingAdminPage(params(['does-not-exist', 'deeper']))))?.notFound).toBe(true);
  });

  it('SCR-04 shows the heading, the line and the link back to /admin without echoing the address', () => {
    const html = renderToStaticMarkup(<AdminNotFound />);
    expect(html).toContain('Сторінку не знайдено');
    expect(html).toContain('Такої сторінки в адмінці немає.');
    expect(html).toMatch(/<a[^>]*href="\/admin"[^>]*>На стартову адмінки<\/a>/);
    expect(html).not.toContain('does-not-exist');
  });
});

describe('signOutAction (AC-10)', () => {
  it('ends the session, clears the cookie on /admin and shows the sign-in form', async () => {
    const err = await caught(signOutAction());
    expect(state.signOut).toHaveBeenCalledWith('tok.1');
    expect(state.deleteCookie).toHaveBeenCalledWith({ name: 'zsj_admin', path: '/admin' });
    expect(err?.url).toBe('/admin/sign-in');
  });

  it('refuses a sign-out posted from another site and changes nothing', async () => {
    state.sameOrigin = false;
    const err = await caught(signOutAction());
    expect(state.signOut).not.toHaveBeenCalled();
    expect(state.deleteCookie).not.toHaveBeenCalled();
    expect(err).toBeUndefined();
  });
});
