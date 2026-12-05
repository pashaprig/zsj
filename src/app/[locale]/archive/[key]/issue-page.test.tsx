import { createTranslator } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError } from '@/shared/errors';
import { renderWithIntl } from '../../../../../tests/helpers/render';
import uk from '../../../../../messages/uk.json';
import ru from '../../../../../messages/ru.json';

const state = vi.hoisted(() => ({ getIssuePage: vi.fn(), listArchiveYear: vi.fn() }));

vi.mock('next-intl/server', () => ({
  setRequestLocale: () => {},
  getTranslations: async ({ locale, namespace }: { locale: 'uk' | 'ru'; namespace: string }) =>
    createTranslator({ locale, messages: locale === 'ru' ? ru : uk, namespace } as never),
}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));
vi.mock('@/modules/issues/server', () => ({
  getIssuePage: (...a: unknown[]) => state.getIssuePage(...a),
  listArchiveYear: (...a: unknown[]) => state.listArchiveYear(...a),
}));
vi.mock('@/shared/env', () => ({ getEnv: () => ({ SITE_URL: 'https://zsj.example/' }) }));

import IssuePage, * as pageModule from './page';

type Locale = 'uk' | 'ru';
const link = (key: string, label: string) => ({ key, label });
const VIEW = {
  key: '2026-11',
  label: '№11, 2026',
  coverUrl: '/covers/ru/2026-11/full',
  articleCount: 3,
  articles: [
    { title: 'Первая <b>статья</b>', href: '/archive/2026-11/pervaya' },
    { title: 'Вторая', href: '/archive/2026-11/vtoraya' },
    { title: 'Третья', href: '/archive/2026-11/tretya' },
  ],
  previous: link('2026-10', '№10, 2026'),
  next: link('2026-13', '№13, 2026'),
  archiveYear: 2026,
};

const props = (locale: Locale, key: string) => ({ params: Promise.resolve({ locale, key }) });
const anchors = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1], m[2]]);

beforeEach(() => {
  state.getIssuePage.mockReset().mockResolvedValue(VIEW);
  state.listArchiveYear.mockReset();
});

describe('Issue page /archive/{issue key} (SCR-02)', () => {
  it('shows back link, heading, full Cover, the count and every title in paper order, previous/next and one Subscribe call (AC-05)', async () => {
    const html = renderWithIntl('ru', await IssuePage(props('ru', '2026-11')));
    expect(state.getIssuePage).toHaveBeenCalledWith('ru', '2026-11');
    expect(state.listArchiveYear).not.toHaveBeenCalled();
    expect(html).toMatch(/<h1[^>]*>№11, 2026<\/h1>/);
    expect(html).toContain('src="/covers/ru/2026-11/full"');
    expect(html).toContain('loading="eager"');
    expect(html).toContain('3 статьи');
    const links = anchors(html);
    expect(links[0]).toEqual(['/ru/archive/2026', expect.stringContaining('Архив 2026')]);
    expect(links.map((l) => l[0])).toEqual(
      expect.arrayContaining(['/ru/archive/2026-11/pervaya', '/ru/archive/2026-11/vtoraya', '/ru/archive/2026-11/tretya']),
    );
    const order = ['pervaya', 'vtoraya', 'tretya'].map((s) => html.indexOf(`/ru/archive/2026-11/${s}`));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).toContain('<ol');
    expect(links).toEqual(expect.arrayContaining([['/ru/archive/2026-10', expect.stringContaining('№10, 2026')]]));
    expect(links).toEqual(expect.arrayContaining([['/ru/archive/2026-13', expect.stringContaining('№13, 2026')]]));
    expect(html.split('Оформить подписку').length - 1).toBe(1);
  });

  it('escapes markup in titles (shown as text)', async () => {
    const html = renderWithIntl('ru', await IssuePage(props('ru', '2026-11')));
    expect(html).toContain('Первая &lt;b&gt;статья&lt;/b&gt;');
  });

  it('uses the plural forms of each locale', async () => {
    state.getIssuePage.mockResolvedValue({ ...VIEW, articleCount: 1 });
    expect(renderWithIntl('uk', await IssuePage(props('uk', '2026-11')))).toContain('1 стаття');
    state.getIssuePage.mockResolvedValue({ ...VIEW, articleCount: 78 });
    expect(renderWithIntl('uk', await IssuePage(props('uk', '2026-11')))).toContain('78 статей');
    state.getIssuePage.mockResolvedValue({ ...VIEW, articleCount: 22 });
    expect(renderWithIntl('ru', await IssuePage(props('ru', '2026-11')))).toContain('22 статьи');
  });

  it('leaves out an absent previous or next link with nothing in its place', async () => {
    state.getIssuePage.mockResolvedValue({ ...VIEW, next: null });
    const html = renderWithIntl('ru', await IssuePage(props('ru', '2026-11')));
    expect(html).toContain('№10, 2026');
    expect(html).not.toContain('№13, 2026');
    expect(html).not.toMatch(/\sdisabled(=|\s|>)|aria-disabled/);
  });

  it('a double issue key reaches the Issue page', async () => {
    await IssuePage(props('uk', '2026-07-08'));
    expect(state.getIssuePage).toHaveBeenCalledWith('uk', '2026-07-08');
  });

  it('maps NotFoundError (malformed, half of a double issue, never created, unpublished) to the same «page not found» (AC-06, AC-07)', async () => {
    state.getIssuePage.mockRejectedValue(new NotFoundError('Issue not found'));
    await expect(IssuePage(props('ru', '2026-12'))).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(IssuePage(props('ru', '2026-07'))).rejects.toThrow('NEXT_NOT_FOUND');
    expect(await pageModule.generateMetadata(props('ru', '2026-12'))).toEqual({});
  });

  it('metadata: paper name + label in the locale, absolute full Cover, no other-language alternate (AC-11)', async () => {
    const meta = await pageModule.generateMetadata(props('ru', '2026-11'));
    expect(meta.title).toBe('Здоровый образ жизни — №11, 2026');
    expect(meta.openGraph?.images).toEqual(['https://zsj.example/covers/ru/2026-11/full']);
    expect(meta.alternates?.languages).toBeUndefined();
    state.getIssuePage.mockResolvedValue({ ...VIEW, coverUrl: '/covers/uk/2026-11/full' });
    expect((await pageModule.generateMetadata(props('uk', '2026-11'))).title).toBe('Здоровий спосіб життя — №11, 2026');
  });
});
