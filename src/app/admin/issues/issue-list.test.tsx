import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IssueList } from '@/modules/issues';

const state = vi.hoisted(() => ({
  signedIn: true,
  guardedPath: '' as string,
  list: undefined as unknown,
  listIssues: vi.fn(),
}));

vi.mock('../_lib/guard', () => ({
  requireAdminPage: async (path: string) => {
    state.guardedPath = path;
    if (!state.signedIn)
      throw Object.assign(new Error('NEXT_REDIRECT'), { url: `/admin/sign-in?next=${path}` });
    return { signedInAt: new Date(0), expiresAt: new Date(1) };
  },
}));
vi.mock('@/modules/issues/server', () => ({ listIssues: state.listIssues }));

import { buttonVariants } from '@/components/ui/button';
import AdminHomePage from '../page';
import IssuesPage from './page';
import { listAddress } from './_lib/list-address';

const UK = '0193a3c0-0000-7000-8000-00000000000a';
const RU = '0193a3c0-0000-7000-8000-00000000000b';

const LIST: IssueList = {
  years: [2026, 2025, 2019],
  openYear: 2026,
  issues: [
    {
      key: '2026-12',
      label: '№12, 2026',
      variants: { uk: { state: 'no_articles', variantId: UK, coverVersion: 'v1' }, ru: { state: 'none' } },
    },
    {
      key: '2026-07-08',
      label: '№7–8, 2026',
      variants: {
        uk: { state: 'none' },
        ru: { state: 'published', variantId: RU, coverVersion: 'v2', articleCount: 78 },
      },
    },
  ],
};

const render = async (params: Record<string, string> = {}) =>
  renderToStaticMarkup(await IssuesPage({ searchParams: Promise.resolve(params) }));

beforeEach(() => {
  state.signedIn = true;
  state.listIssues.mockReset();
  state.listIssues.mockResolvedValue(LIST);
});

describe('SCR-01 list of Issues (AC-05, AC-07, AC-12)', () => {
  it("default: headings newest first, the open year's rows, closed years as links without Covers", async () => {
    const html = await render();
    expect(html).toContain('<h1');
    expect(html).toContain('Номери');
    expect(html).toContain('href="/admin/issues/new"');
    expect(html.indexOf('№12, 2026')).toBeLessThan(html.indexOf('№7–8, 2026'));
    expect(html).toContain('id="2026-12"');
    expect(html).toContain('href="/admin/issues?year=2025"');
    expect(html).toContain('href="/admin/issues?year=2019"');
    expect(html.match(/<img/g)).toHaveLength(2);
    expect(state.listIssues).toHaveBeenCalledWith(undefined);
  });

  it('cell «no articles yet»: thumbnail from the Admin Cover route and replace / delete actions', async () => {
    const html = await render();
    expect(html).toContain(`src="/admin/covers/${UK}/thumb?v=v1"`);
    expect(html).toContain('alt="Обкладинка недоступна"');
    expect(html).toContain('width="80"');
    expect(html).toContain('Ще без статей');
    expect(html).toContain('href="/admin/issues/2026-12/uk/cover"');
    expect(html).toContain('href="/admin/issues/2026-12/uk/delete"');
  });

  it('cell «no variant» is neutral with «+ Додати»', async () => {
    const html = await render();
    expect(html).toContain('Немає версії');
    expect(html).toContain('href="/admin/issues/2026-12/ru/add"');
  });

  it('cell «published» shows its article count and never a delete action (AC-10)', async () => {
    const html = await render();
    expect(html).toContain('Опубліковано, 78 статей');
    expect(html).toContain('href="/admin/issues/2026-07-08/ru/cover"');
    expect(html).not.toContain('href="/admin/issues/2026-07-08/ru/delete"');
  });

  it('opens the year named in the address', async () => {
    await render({ year: '2019' });
    expect(state.listIssues).toHaveBeenCalledWith(2019);
    await render({ year: 'abc' });
    expect(state.listIssues).toHaveBeenLastCalledWith(undefined);
  });

  it('empty: «Номерів ще немає.» with «+ Створити номер»', async () => {
    state.listIssues.mockResolvedValue({ years: [], openYear: null, issues: [] });
    const html = await render();
    expect(html).toContain('Номерів ще немає.');
    expect(html).toContain('href="/admin/issues/new"');
  });

  it.each([
    [{ done: 'created', at: '2026-12' }, 'Створено №12, 2026'],
    [{ done: 'added', at: '2026-12', lang: 'uk' }, 'Додано українську версію №12, 2026'],
    [{ done: 'replaced', at: '2026-12' }, 'Обкладинку замінено'],
    [{ done: 'deleted_issue', at: '2026-11' }, 'Видалено №11, 2026'],
    [{ done: 'deleted_variant', at: '2026-12', lang: 'ru' }, 'Видалено російську версію №12, 2026'],
  ])('success notice %o', async (params, text) => {
    const html = await render(params);
    expect(html).toContain('role="status"');
    expect(html).toContain(text);
  });

  it.each([
    [
      'variant_published',
      'Цю версію не можна видалити: її статті опубліковані, і посилання читачів мають працювати',
    ],
    ['variant_gone', 'Цієї версії вже немає'],
    ['issue_gone', 'Цього номера вже немає'],
  ])('error notice %s', async (error, text) => {
    const html = await render({ error });
    expect(html).toContain('role="alert"');
    expect(html).toContain(text);
  });

  it('ignores an unknown notice', async () => {
    const html = await render({ done: 'hacked', at: '<script>' });
    expect(html).not.toContain('role="status"');
    expect(html).not.toContain('<script>');
  });

  it('redirect: without a session nothing of the list renders', async () => {
    state.signedIn = false;
    await expect(render({ year: '2019' })).rejects.toMatchObject({
      url: expect.stringContaining('/admin/sign-in'),
    });
    expect(state.guardedPath).toBe('/admin/issues?year=2019');
    expect(state.listIssues).not.toHaveBeenCalled();
  });
});

describe('listAddress', () => {
  it('builds the list address with its notice and anchor', () => {
    expect(listAddress({ done: 'created', at: '2026-11' })).toBe(
      '/admin/issues?year=2026&done=created&at=2026-11#2026-11',
    );
    expect(listAddress({ done: 'added', at: '2026-07-08', lang: 'uk' })).toBe(
      '/admin/issues?year=2026&done=added&at=2026-07-08&lang=uk#2026-07-08',
    );
    expect(listAddress({ error: 'variant_gone' })).toBe('/admin/issues?error=variant_gone');
  });
});

describe('SCR-07 Admin start page', () => {
  it('links to «Номери»', async () => {
    const html = renderToStaticMarkup(await AdminHomePage());
    expect(html).toContain('href="/admin/issues"');
    expect(html).toContain('Номери');
  });

  it('draws the link with the Button link primitive, like every other Admin link (screens.md SCR-07)', async () => {
    const html = renderToStaticMarkup(await AdminHomePage());
    const link = html.match(/<a[^>]*href="\/admin\/issues"[^>]*>/)?.[0] ?? '';
    expect(link).toContain(buttonVariants({ variant: 'link', className: 'px-0' }).split(' ').at(-1));
    for (const cls of buttonVariants({ variant: 'link' }).split(' ').filter((c) => c.startsWith('text-primary')))
      expect(link).toContain(cls);
  });
});
