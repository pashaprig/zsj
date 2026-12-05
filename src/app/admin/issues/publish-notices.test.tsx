import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IssueList } from '@/modules/issues';

/**
 * SCR-07 changes (T23; AC-14): the list of Issues shows the publish success notice and the gone-after-publish error.
 *   ?done=published&at=2026-11&lang=ru&count=80 -> status «Опубліковано 80 статей — №11, 2026, російська версія»
 *   ?error=publish_gone                          -> alert  «Цієї версії вже немає — жодна стаття не стала публічною»
 */
const state = vi.hoisted(() => ({ listIssues: vi.fn() }));

vi.mock('../_lib/guard', () => ({
  requireAdminPage: async () => ({ signedInAt: new Date(0), expiresAt: new Date(1) }),
}));
vi.mock('@/modules/issues/server', () => ({ listIssues: state.listIssues }));

import IssuesPage from './page';

const LIST: IssueList = {
  years: [2026],
  openYear: 2026,
  issues: [
    {
      key: '2026-11',
      label: '№11, 2026',
      variants: {
        uk: { state: 'none' },
        ru: { state: 'published', variantId: '0193a3c0-0000-7000-8000-00000000000b', coverVersion: 'v2', articleCount: 80 },
      },
    },
  ],
};
const render = async (params: Record<string, string>) =>
  renderToStaticMarkup(await IssuesPage({ searchParams: Promise.resolve(params) }));

beforeEach(() => {
  state.listIssues.mockReset();
  state.listIssues.mockResolvedValue(LIST);
});

describe('SCR-07 publish notices (AC-14)', () => {
  it('success: «Опубліковано 80 статей — №11, 2026, російська версія» as a status', async () => {
    const html = await render({ year: '2026', done: 'published', at: '2026-11', lang: 'ru', count: '80' });
    expect(html).toMatch(/role="status"[^>]*>[^<]*Опубліковано 80 статей — №11, 2026, російська версія/);
  });

  it('success for the Ukrainian variant', async () => {
    const html = await render({ done: 'published', at: '2026-11', lang: 'uk', count: '12' });
    expect(html).toContain('Опубліковано 12 статей — №11, 2026, українська версія');
  });

  it('a success notice without a plain count, a known language or a real Issue is ignored', async () => {
    const ignored: Record<string, string>[] = [
      { done: 'published', at: '2026-11', lang: 'ru', count: 'abc' },
      { done: 'published', at: '2026-11', lang: 'ru' },
      { done: 'published', at: '2026-11', lang: 'de', count: '80' },
      { done: 'published', at: 'nope', lang: 'ru', count: '80' },
    ];
    for (const params of ignored) {
      const html = await render(params);
      expect(html, JSON.stringify(params)).not.toContain('role="status"');
      expect(html).not.toContain('Опубліковано 80');
    }
  });

  it('gone after publish: an alert that nothing became public', async () => {
    const html = await render({ error: 'publish_gone' });
    expect(html).toMatch(/role="alert"[^>]*>[^<]*Цієї версії вже немає — жодна стаття не стала публічною/);
  });

  it('the older «variant_gone» notice keeps its short text', async () => {
    const html = await render({ error: 'variant_gone' });
    expect(html).toContain('Цієї версії вже немає');
    expect(html).not.toContain('жодна стаття не стала публічною');
  });
});
