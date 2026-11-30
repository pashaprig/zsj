import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';
import { newId } from '@/shared/ids';
import { addVariant } from './add-variant';
import { createAdminFakes, fakePicture } from './admin-fakes.test-helpers';

const good = fakePicture();

async function withRu() {
  const f = createAdminFakes();
  const issueId = newId();
  const ru = { id: newId(), language: 'ru' as const, coverVersion: newId() };
  await f.store.createIssue({
    issue: { id: issueId, year: 2026, numberLow: 11, numberHigh: 11 },
    numbers: [11],
    variants: [ru],
  });
  f.state.variants.get(ru.id)!.publishedAt = new Date('2026-11-01T00:00:00Z');
  return { f, issueId, ru };
}

async function rejection(p: Promise<unknown>) {
  return p.then(
    () => {
      throw new Error('expected a rejection');
    },
    (e: unknown) => e,
  );
}

describe('addVariant (AC-03, AC-05, AC-06)', () => {
  it('adds the other language with its Cover, unpublished, leaving the first variant unchanged (AC-05)', async () => {
    const { f, ru } = await withRu();
    const added = await addVariant(f, { key: '2026-11', language: 'uk', cover: good });
    expect(added.key).toEqual({ year: 2026, low: 11, high: 11 });
    expect(added.variant).toMatchObject({ language: 'uk', publishedAt: null });
    expect(await f.coverStore.read(added.variant.id, added.variant.coverVersion, 'thumb')).not.toBeNull();
    expect(f.state.variants.get(ru.id)).toMatchObject({
      coverVersion: ru.coverVersion,
      publishedAt: expect.any(Date),
    });
  });

  it('refuses a taken language with the existing variant id before processing (AC-06)', async () => {
    const { f, ru } = await withRu();
    const err = await rejection(addVariant(f, { key: '2026-11', language: 'ru', cover: good }));
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as ConflictError).details).toEqual({ reason: 'language_taken', variant_id: ru.id });
    expect(f.processor.calls.process).toBe(0);
  });

  it('refuses a taken language on a lost race and removes the copies it wrote (AC-06)', async () => {
    const { f, ru } = await withRu();
    const racing = {
      ...f,
      store: {
        ...f.store,
        findIssue: async () => ({
          ...(await f.store.findIssue({ year: 2026, low: 11, high: 11 }))!,
          variants: [],
        }),
      },
    };
    const err = await rejection(addVariant(racing, { key: '2026-11', language: 'ru', cover: good }));
    expect((err as ConflictError).details).toEqual({ reason: 'language_taken', variant_id: ru.id });
    expect(f.processor.calls.process).toBe(1);
    expect(f.state.files.size).toBe(0);
  });

  it('rejects a bad picture with its reason and adds nothing (AC-03)', async () => {
    const { f } = await withRu();
    const err = await rejection(
      addVariant(f, { key: '2026-11', language: 'uk', cover: fakePicture({ width: 7000 }) }),
    );
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).details).toEqual({ covers: [{ reason: 'side_too_long' }] });
    expect(f.state.variants.size).toBe(1);
  });

  it.each([
    ['a key that does not parse', '2026-7', 'uk'],
    ['an unknown language', '2026-11', 'en'],
    ['an Issue that does not exist', '2026-12', 'uk'],
  ])('answers NotFound for %s', async (_name, key, language) => {
    const { f } = await withRu();
    await expect(addVariant(f, { key, language, cover: good })).rejects.toBeInstanceOf(NotFoundError);
    expect(f.processor.calls.process).toBe(0);
  });

  it('removes the copies when the Issue was deleted meanwhile', async () => {
    const { f, issueId } = await withRu();
    const stale = {
      ...f,
      store: {
        ...f.store,
        addVariant: async () => {
          throw new NotFoundError('The Issue no longer exists');
        },
      },
    };
    await expect(addVariant(stale, { key: '2026-11', language: 'uk', cover: good })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(f.state.files.size).toBe(0);
    expect(issueId).toBeTruthy();
  });
});
