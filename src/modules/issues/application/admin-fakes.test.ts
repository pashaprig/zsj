import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError } from '@/shared/errors';
import { newId } from '@/shared/ids';
import { createAdminFakes, fakePicture } from './admin-fakes.test-helpers';

const variant = (language: 'uk' | 'ru') => ({ id: newId(), language, coverVersion: newId() });

async function seed(
  fakes: ReturnType<typeof createAdminFakes>,
  year: number,
  numbers: number[],
  langs: readonly ('uk' | 'ru')[] = ['ru'],
) {
  const id = newId();
  const variants = langs.map((l) => variant(l));
  await fakes.store.createIssue({
    issue: { id, year, numberLow: numbers[0]!, numberHigh: numbers[numbers.length - 1]! },
    numbers,
    variants,
  });
  return { id, variants };
}

const conflictDetails = async (p: Promise<unknown>) => {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(ConflictError);
  return (err as ConflictError).details;
};

describe('in-memory IssueStore refuses like the database (AC-04, AC-06, AC-10)', () => {
  it('refuses a number held by a double issue, naming the holder', async () => {
    const f = createAdminFakes();
    await seed(f, 2026, [7, 8]);
    expect(await f.store.findHolder(2026, [7])).toEqual({ year: 2026, low: 7, high: 8 });
    expect(
      await conflictDetails(
        f.store.createIssue({
          issue: { id: newId(), year: 2026, numberLow: 7, numberHigh: 7 },
          numbers: [7],
          variants: [variant('uk')],
        }),
      ),
    ).toEqual({ reason: 'issue_exists', holder_key: '2026-07-08' });
    expect(f.state.issues.size).toBe(1);
  });

  it('refuses a double issue when one of its numbers is held', async () => {
    const f = createAdminFakes();
    await seed(f, 2026, [8]);
    expect(
      await conflictDetails(
        f.store.createIssue({
          issue: { id: newId(), year: 2026, numberLow: 7, numberHigh: 8 },
          numbers: [7, 8],
          variants: [variant('uk')],
        }),
      ),
    ).toEqual({ reason: 'issue_exists', holder_key: '2026-08' });
    expect(await f.store.findHolder(2026, [7])).toBeNull();
  });

  it('refuses a second variant of one language, naming the existing variant', async () => {
    const f = createAdminFakes();
    const { id, variants } = await seed(f, 2026, [11]);
    expect(await conflictDetails(f.store.addVariant(id, variant('ru')))).toEqual({
      reason: 'language_taken',
      variant_id: variants[0]!.id,
    });
    await f.store.addVariant(id, variant('uk'));
    expect((await f.store.findIssue({ year: 2026, low: 11, high: 11 }))?.variants).toHaveLength(2);
  });

  it('answers NotFound when adding a variant to a missing Issue', async () => {
    const f = createAdminFakes();
    await expect(f.store.addVariant(newId(), variant('uk'))).rejects.toBeInstanceOf(NotFoundError);
  });

  it('refuses to delete a published variant and deletes the Issue with its last variant', async () => {
    const f = createAdminFakes();
    const { variants } = await seed(f, 2026, [12], ['uk', 'ru']);
    f.state.variants.get(variants[1]!.id)!.publishedAt = new Date();
    expect(await conflictDetails(f.store.deleteVariant(variants[1]!.id))).toEqual({
      reason: 'variant_published',
    });

    const one = await seed(f, 2026, [13]);
    expect(await f.store.deleteVariant(one.variants[0]!.id)).toEqual({
      issueDeleted: true,
      coverVersion: one.variants[0]!.coverVersion,
    });
    expect(await f.store.findHolder(2026, [13])).toBeNull();
    await expect(f.store.deleteVariant(one.variants[0]!.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('replaces a Cover version and returns the old one; locks only existing variants', async () => {
    const f = createAdminFakes();
    const { variants } = await seed(f, 2026, [14]);
    const next = newId();
    expect(await f.store.replaceCoverVersion(variants[0]!.id, next)).toBe(variants[0]!.coverVersion);
    expect((await f.reader.variantById(variants[0]!.id))?.coverVersion).toBe(next);
    await expect(f.store.replaceCoverVersion(newId(), next)).rejects.toBeInstanceOf(NotFoundError);
    await expect(f.store.withLockedVariant(newId(), async () => 1)).rejects.toBeInstanceOf(NotFoundError);
    expect(await f.store.withLockedVariant(variants[0]!.id, async (v) => v.language)).toBe('ru');
  });
});

describe('in-memory reader, processor and Cover store', () => {
  it('lists years newest first and an open year by higher number', async () => {
    const f = createAdminFakes();
    await seed(f, 2025, [3]);
    await seed(f, 2026, [7, 8]);
    await seed(f, 2026, [9]);
    expect(await f.reader.years()).toEqual([2026, 2025]);
    expect((await f.reader.issuesOfYear(2026)).map((i) => i.numberHigh)).toEqual([9, 8]);
    expect(await f.reader.liveCovers()).toHaveLength(3);
  });

  it('reads a fake picture header and refuses garbage as unreadable', async () => {
    const f = createAdminFakes();
    expect(
      await f.processor.readHeader(fakePicture({ format: 'png', width: 800, height: 1100 })),
    ).toMatchObject({
      format: 'png',
      width: 800,
      height: 1100,
    });
    expect(await f.processor.readHeader(new Uint8Array([1, 2, 3]))).toBe('unreadable');
  });

  it('keeps written copies by variant and version until removed', async () => {
    const f = createAdminFakes();
    const v = newId();
    const ver = newId();
    await f.coverStore.write(v, ver, await f.processor.process(fakePicture()));
    expect(await f.coverStore.read(v, ver, 'thumb')).not.toBeNull();
    await f.coverStore.removeVariant(v);
    expect(await f.coverStore.read(v, ver, 'thumb')).toBeNull();
  });
});
