import { createTranslator } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError } from '@/shared/errors';
import { renderWithIntl } from '../../../../tests/helpers/render';
import uk from '../../../../messages/uk.json';
import ru from '../../../../messages/ru.json';

const state = vi.hoisted(() => ({
  listArchiveYear: vi.fn(),
  resolveArchiveYear: vi.fn(),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: () => {},
  getTranslations: async ({ locale, namespace }: { locale: 'uk' | 'ru'; namespace: string }) =>
    createTranslator({ locale, messages: locale === 'ru' ? ru : uk, namespace } as never),
}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  notFound: () => {
    state.notFound();
    throw new Error('NEXT_NOT_FOUND');
  },
}));
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  redirect: (arg: unknown) => {
    state.redirect(arg);
    throw new Error('NEXT_REDIRECT');
  },
}));
vi.mock('@/modules/issues/server', () => ({
  listArchiveYear: (...a: unknown[]) => state.listArchiveYear(...a),
  resolveArchiveYear: (...a: unknown[]) => state.resolveArchiveYear(...a),
  getIssuePage: async () => {
    throw new NotFoundError('Issue not found');
  },
}));
vi.mock('@/shared/env', () => ({ getEnv: () => ({ SITE_URL: 'https://zsj.example' }) }));

import ArchiveRoot, * as rootModule from './page';
import ArchiveKey, * as keyModule from './[key]/page';

type Locale = 'uk' | 'ru';

const tile = (key: string, label: string) => ({ key, label, thumbUrl: `/covers/ru/${key}/thumb` });
const VIEW_2026 = {
  year: 2026,
  years: [2026, 2025, 2024],
  tiles: [tile('2026-10', '№10, 2026'), tile('2026-09', '№9, 2026'), tile('2026-07-08', '№7–8, 2026')],
  counterpartYear: true,
};

const rootProps = (locale: Locale, year?: string | string[]) => ({
  params: Promise.resolve({ locale }),
  searchParams: Promise.resolve(year === undefined ? {} : { year }),
});
const keyProps = (locale: Locale, key: string) => ({ params: Promise.resolve({ locale, key }) });
const anchors = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);

beforeEach(() => {
  state.listArchiveYear.mockReset().mockResolvedValue(VIEW_2026);
  state.resolveArchiveYear.mockReset().mockResolvedValue({ kind: 'year', year: 2026 });
  state.redirect.mockReset();
  state.notFound.mockReset();
});

describe('archive routes opt out of static rendering (ADR-0001)', () => {
  it('both archive routes are force-dynamic', () => {
    expect(rootModule.dynamic).toBe('force-dynamic');
    expect(keyModule.dynamic).toBe('force-dynamic');
  });
});

describe('archive root /archive (AC-01, AC-02, AC-04, AC-09)', () => {
  it('shows the newest year’s tiles newest first with the year switcher and one Subscribe call', async () => {
    const html = renderWithIntl('ru', await ArchiveRoot(rootProps('ru')));
    expect(state.resolveArchiveYear).toHaveBeenCalledWith('ru', undefined);
    expect(state.listArchiveYear).toHaveBeenCalledWith('ru', '2026');
    expect(html).toContain('Архив номеров · 2026');
    const labels = [...html.matchAll(/alt="([^"]+)"/g)].map((m) => m[1]);
    expect(labels).toEqual(['№10, 2026', '№9, 2026', '№7–8, 2026']);
    expect(anchors(html)).toEqual(
      expect.arrayContaining(['/ru/archive/2026-10', '/ru/archive/2026-09', '/ru/archive/2026-07-08', '/ru/archive/2025']),
    );
    expect(html).toContain('aria-current="page"');
    expect(html.split('Оформить подписку').length - 1).toBe(1);
  });

  it('shows the empty archive with only the Subscribe call when nothing is Published (AC-04)', async () => {
    state.resolveArchiveYear.mockResolvedValue({ kind: 'empty' });
    const html = renderWithIntl('uk', await ArchiveRoot(rootProps('uk')));
    expect(html).toContain('Архів номерів');
    expect(html).not.toContain('Архів номерів ·');
    expect(html).toContain(uk.Archive.empty);
    expect(html).not.toContain('<img');
    expect(html).not.toContain(uk.Archive.years);
    expect(html).toContain('Оформити передплату');
    expect(state.listArchiveYear).not.toHaveBeenCalled();
  });

  it('redirects a year hint to the resolved year page (AC-09)', async () => {
    state.resolveArchiveYear.mockResolvedValue({ kind: 'year', year: 2025 });
    await expect(ArchiveRoot(rootProps('ru', '2023'))).rejects.toThrow('NEXT_REDIRECT');
    expect(state.resolveArchiveYear).toHaveBeenCalledWith('ru', '2023');
    expect(state.redirect).toHaveBeenCalledWith({ href: '/archive/2025', locale: 'ru' });
  });

  it('renders the empty archive instead of redirecting when the hinted language has nothing (AC-09)', async () => {
    state.resolveArchiveYear.mockResolvedValue({ kind: 'empty' });
    const html = renderWithIntl('uk', await ArchiveRoot(rootProps('uk', '2026')));
    expect(state.redirect).not.toHaveBeenCalled();
    expect(html).toContain(uk.Archive.empty);
  });

  it('uses only the first value of a repeated hint and never echoes it', async () => {
    await expect(ArchiveRoot(rootProps('uk', ['<script>', '2026']))).rejects.toThrow('NEXT_REDIRECT');
    expect(state.resolveArchiveYear).toHaveBeenCalledWith('uk', '<script>');
    expect(state.redirect).toHaveBeenCalledWith({ href: '/archive/2026', locale: 'uk' });
  });
});

describe('archive year page /archive/{year} (AC-02, AC-03, AC-11)', () => {
  it('renders the year view for a year segment', async () => {
    state.listArchiveYear.mockResolvedValue({ ...VIEW_2026, year: 2025 });
    const html = renderWithIntl('ru', await ArchiveKey(keyProps('ru', '2025')));
    expect(state.listArchiveYear).toHaveBeenCalledWith('ru', '2025');
    expect(html).toContain('Архив номеров · 2025');
  });

  it('maps a NotFoundError (empty year, unpublished-only year) to «page not found» (AC-03)', async () => {
    state.listArchiveYear.mockRejectedValue(new NotFoundError('Archive year not found'));
    await expect(ArchiveKey(keyProps('ru', '2023'))).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it.each(['1990', '3000', 'word', '<b>x</b>'])('a segment that is neither a year nor an Issue key (%s) is not found', async (s) => {
    await expect(ArchiveKey(keyProps('uk', s))).rejects.toThrow('NEXT_NOT_FOUND');
    expect(state.listArchiveYear).not.toHaveBeenCalled();
  });

  it('names the counterpart year page absolutely only when the other language has the year (AC-11)', async () => {
    const meta = await keyModule.generateMetadata(keyProps('ru', '2026'));
    expect(meta.title).toBe('Архив номеров · 2026 — ЗОЖ');
    expect(meta.alternates?.languages).toEqual({ uk: 'https://zsj.example/archive/2026' });

    state.listArchiveYear.mockResolvedValue({ ...VIEW_2026, counterpartYear: false });
    const none = await keyModule.generateMetadata(keyProps('ru', '2026'));
    expect(none.alternates?.languages).toBeUndefined();
  });

  it('a Ukrainian year page points to the Russian counterpart under /ru', async () => {
    const meta = await keyModule.generateMetadata(keyProps('uk', '2026'));
    expect(meta.alternates?.languages).toEqual({ ru: 'https://zsj.example/ru/archive/2026' });
  });

  it('takes the archive titles from messages, with the paper’s name in the page language', async () => {
    expect((await rootModule.generateMetadata({ params: Promise.resolve({ locale: 'ru' }) })).title).toBe('Архив номеров — ЗОЖ');
    expect((await rootModule.generateMetadata({ params: Promise.resolve({ locale: 'uk' }) })).title).toBe('Архів номерів — ЗСЖ');
    expect((await keyModule.generateMetadata(keyProps('uk', '2026'))).title).toBe('Архів номерів · 2026 — ЗСЖ');
  });

  it('metadata of a missing year is empty, not an error', async () => {
    state.listArchiveYear.mockRejectedValue(new NotFoundError('Archive year not found'));
    expect(await keyModule.generateMetadata(keyProps('uk', '2023'))).toEqual({});
  });
});
