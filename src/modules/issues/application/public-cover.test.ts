import { describe, expect, it } from 'vitest';
import { NotFoundError } from '@/shared/errors';
import { fakeCoverFiles, fakeIssuePageReader } from './fakes.test-helpers';
import { getPublicCover } from './public-cover';

const reader = fakeIssuePageReader([
  { lang: 'ru', key: '2026-11', published: true },
  { lang: 'ru', key: '2026-07-08', published: true },
  { lang: 'ru', key: '2026-12', published: false },
  { lang: 'ru', key: '2026-13', published: true }, // Published, but its Cover file is missing
]);
const bytes = new Uint8Array([1, 2, 3]);
const files = () =>
  fakeCoverFiles({
    'ru/2026-11/full': { version: 'v1', bytes },
    'ru/2026-11/thumb': { version: 'v2', bytes },
    'ru/2026-07-08/thumb': { version: 'v3', bytes },
    'ru/2026-12/full': { version: 'v4', bytes },
  });

describe('getPublicCover', () => {
  it('returns the picture of a Published variant with its version tag', async () => {
    const { coverFiles } = files();
    expect(await getPublicCover(reader, coverFiles, 'ru', '2026-11', 'full')).toEqual({
      kind: 'file',
      bytes,
      etag: '"v1"',
    });
    expect(await getPublicCover(reader, coverFiles, 'ru', '2026-07-08', 'thumb')).toMatchObject({ etag: '"v3"' });
  });

  it('returns not-modified without reading the file when If-None-Match matches', async () => {
    const { coverFiles, counter } = files();
    expect(await getPublicCover(reader, coverFiles, 'ru', '2026-11', 'full', '"v1"')).toEqual({
      kind: 'not-modified',
      etag: '"v1"',
    });
    expect(counter.reads).toBe(0);
  });

  it('returns the file again when If-None-Match names an older version', async () => {
    const { coverFiles } = files();
    expect(await getPublicCover(reader, coverFiles, 'ru', '2026-11', 'full', '"v0"')).toMatchObject({ kind: 'file' });
  });

  it.each([
    ['en', '2026-11', 'full'],
    ['ru', '2026-11', 'medium'],
    ['ru', '2026-07', 'thumb'],
    ['ru', 'abc', 'full'],
    ['ru', '2026-05', 'full'],
    ['ru', '2026-13', 'full'],
    ['uk', '2026-11', 'full'],
  ])('%s/%s/%s → NotFoundError', async (lang, key, size) => {
    const { coverFiles } = files();
    await expect(getPublicCover(reader, coverFiles, lang, key, size)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('AC-07: an unpublished Cover is not found exactly like a missing one, even though its file exists', async () => {
    const { coverFiles, counter } = files();
    const unpublished = await getPublicCover(reader, coverFiles, 'ru', '2026-12', 'full').catch((e: unknown) => e);
    const missing = await getPublicCover(reader, coverFiles, 'ru', '2026-05', 'full').catch((e: unknown) => e);
    expect(unpublished).toBeInstanceOf(NotFoundError);
    expect((unpublished as Error).message).toBe((missing as Error).message);
    expect(counter.reads).toBe(0);
  });
});
