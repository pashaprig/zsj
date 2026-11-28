import { describe, expect, it } from 'vitest';
import { NotFoundError } from '@/shared/errors';
import { fakeIssuePageReader } from './fakes.test-helpers';
import { getIssuePage } from './issue-page';

const titles = Array.from({ length: 78 }, (_, i) => `Стаття ${i + 1}`);
const reader = fakeIssuePageReader([
  { lang: 'ru', key: '2025-24', published: true, titles: ['a'] },
  { lang: 'ru', key: '2026-07-08', published: true, titles: ['b'] },
  { lang: 'ru', key: '2026-10', published: true, titles: ['c'] },
  { lang: 'ru', key: '2026-11', published: true, titles },
  { lang: 'ru', key: '2026-12', published: false, titles: ['hidden'] },
  { lang: 'ru', key: '2026-13', published: true, titles: ['d'] },
  { lang: 'uk', key: '2026-14', published: true, titles: ['e'] },
]);

describe('getIssuePage', () => {
  it('AC-05: Cover, label, count and all titles in paper order, each linking to its article page', async () => {
    const view = await getIssuePage(reader, 'ru', '2026-11');
    expect(view.key).toBe('2026-11');
    expect(view.label).toBe('№11, 2026');
    expect(view.coverUrl).toBe('/covers/ru/2026-11/full');
    expect(view.articleCount).toBe(78);
    expect(view.articles.map((a) => a.title)).toEqual(titles);
    expect(view.articles[0]).toEqual({ title: 'Стаття 1', href: '/archive/2026-11/article-1' });
    expect(view.archiveYear).toBe(2026);
  });

  it('AC-05 + AC-07: previous / next are Published variants of the same language; the unpublished one is skipped', async () => {
    const view = await getIssuePage(reader, 'ru', '2026-11');
    expect(view.previous).toEqual({ key: '2026-10', label: '№10, 2026' });
    expect(view.next).toEqual({ key: '2026-13', label: '№13, 2026' });
  });

  it('AC-05: neighbours cross year boundaries and are left out at the ends', async () => {
    const oldest = await getIssuePage(reader, 'ru', '2025-24');
    expect(oldest.previous).toBeNull();
    expect(oldest.next).toEqual({ key: '2026-07-08', label: '№7–8, 2026' });
    expect((await getIssuePage(reader, 'ru', '2026-07-08')).previous).toEqual({ key: '2025-24', label: '№24, 2025' });
    expect((await getIssuePage(reader, 'ru', '2026-13')).next).toBeNull();
  });

  it.each(['2026-07', '2026-08', '2026-99', '2026-11-12', '2026-1', '26-11', 'abc', '<b>x</b>', '2026', '2026-05', ''])(
    'AC-06: %j → NotFoundError, never a different Issue',
    async (segment) => {
      const err = await getIssuePage(reader, 'ru', segment).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(NotFoundError);
      if (segment) expect((err as Error).message).not.toContain(segment);
    },
  );

  it('AC-07: an unpublished variant is not found exactly like a never-created one', async () => {
    const unpublished = await getIssuePage(reader, 'ru', '2026-12').catch((e: unknown) => e);
    const missing = await getIssuePage(reader, 'ru', '2026-05').catch((e: unknown) => e);
    expect(unpublished).toBeInstanceOf(NotFoundError);
    expect((unpublished as Error).message).toBe((missing as Error).message);
  });

  it('AC-07: a variant Published only in the other language is not found', async () => {
    await expect(getIssuePage(reader, 'ru', '2026-14')).rejects.toBeInstanceOf(NotFoundError);
  });
});
