import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ status: 'available', check: { kind: 'none' } as { kind: string } }));

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'tok.1' }) }) }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url });
  },
}));
vi.mock('@/modules/auth', () => ({
  SESSION_COOKIE_NAME: 'zsj_admin',
  getAuthStatus: () => state.status,
  checkSession: () => state.check,
  safeReturnTarget: (n?: string) => (n?.startsWith('/admin/') && !n.startsWith('/admin/sign-in') ? n : '/admin'),
}));
vi.mock('./actions', () => ({ signInAction: async () => ({ kind: 'idle' }) }));

import SignInPage, { metadata } from './page';

const render = async (sp: Record<string, string>) =>
  renderToStaticMarkup(await SignInPage({ searchParams: Promise.resolve(sp) }));

beforeEach(() => {
  state.status = 'available';
  state.check = { kind: 'none' };
});

describe('SCR-01 page', () => {
  it('has the title «Вхід — Адмінка ЗСЖ» and the plain brand line', async () => {
    expect(await render({})).toContain('Вхід в адмінку');
    expect(metadata.title).toBe('Вхід — Адмінка ЗСЖ');
    expect(await render({})).toContain('ЗСЖ · Адмінка');
  });

  it('keeps a validated next and drops an unsafe one (AC-01)', async () => {
    expect(await render({ next: '/admin/issues' })).toMatch(/name="next"[^>]*value="\/admin\/issues"/);
    expect(await render({ next: 'https://evil.example' })).toMatch(/name="next"[^>]*value="\/admin"/);
  });

  it('shows the expiry note for expired=1 (AC-09)', async () => {
    expect(await render({ expired: '1' })).toContain('Сесія завершилася. Увійдіть знову.');
  });

  it('shows the unavailable state when the configuration is unavailable (AC-03)', async () => {
    state.status = 'unavailable';
    const html = await render({ expired: '1' });
    expect(html).toContain('Вхід тимчасово недоступний.');
    expect(html).not.toContain('Сесія завершилася');
  });

  it('sends a signed-in Admin to /admin', async () => {
    state.check = { kind: 'valid' };
    const err = await render({}).catch((e) => e);
    expect(err.url).toBe('/admin');
  });
});
