import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError } from '@/shared/errors';
import { newId } from '@/shared/ids';
import { createAdminFakes } from './admin-fakes.test-helpers';
import { deleteVariant } from './delete-variant';

async function issueWith(langs: ('uk' | 'ru')[], published: ('uk' | 'ru')[] = []) {
  const f = createAdminFakes();
  const variants = langs.map((language) => ({ id: newId(), language, coverVersion: newId() }));
  await f.store.createIssue({
    issue: { id: newId(), year: 2026, numberLow: 12, numberHigh: 12 },
    numbers: [12],
    variants,
  });
  for (const v of variants) {
    if (published.includes(v.language)) f.state.variants.get(v.id)!.publishedAt = new Date();
    await f.coverStore.write(v.id, v.coverVersion, { full: Uint8Array.of(1), thumb: Uint8Array.of(2) });
  }
  const id = (l: 'uk' | 'ru') => variants.find((v) => v.language === l)!.id;
  return { f, id };
}

describe('deleteVariant (AC-09, AC-10)', () => {
  it.each([
    ['one of two was confirmed, but the other variant went meanwhile', ['uk'], false],
    ['the whole Issue was confirmed, but another variant came meanwhile', ['uk', 'ru'], true],
  ] as const)('refuses issue_changed and deletes nothing when %s (review F12)', async (_n, langs, confirmed) => {
    const { f, id } = await issueWith([...langs]);
    const err = await deleteVariant(f, id('uk'), { issueDeleted: confirmed }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as ConflictError).details).toEqual({ reason: 'issue_changed' });
    expect(f.state.variants.has(id('uk'))).toBe(true);
    expect(f.state.issues.size).toBe(1);
    expect([...f.state.files.keys()].some((k) => k.startsWith(id('uk')))).toBe(true);
  });

  it('deletes when what was confirmed still holds', async () => {
    const { f, id } = await issueWith(['uk']);
    expect(await deleteVariant(f, id('uk'), { issueDeleted: true })).toEqual({ issueDeleted: true });
  });

  it('deletes the only variant with its Issue and its Cover files (AC-09)', async () => {
    const { f, id } = await issueWith(['uk']);
    expect(await deleteVariant(f, id('uk'))).toEqual({ issueDeleted: true });
    expect(f.state.issues.size).toBe(0);
    expect(f.state.files.size).toBe(0);
  });

  it('deletes one of two variants and keeps the published one untouched', async () => {
    const { f, id } = await issueWith(['uk', 'ru'], ['ru']);
    expect(await deleteVariant(f, id('uk'))).toEqual({ issueDeleted: false });
    expect(f.state.variants.has(id('ru'))).toBe(true);
    expect([...f.state.files.keys()].every((k) => k.startsWith(id('ru')))).toBe(true);
  });

  it('refuses a published variant and removes nothing (AC-10)', async () => {
    const { f, id } = await issueWith(['ru'], ['ru']);
    const err = await deleteVariant(f, id('ru')).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as ConflictError).details).toEqual({ reason: 'variant_published' });
    expect(f.state.files.size).toBe(1);
  });

  it('answers NotFound when the variant is already gone', async () => {
    const { f, id } = await issueWith(['uk']);
    await deleteVariant(f, id('uk'));
    await expect(deleteVariant(f, id('uk'))).rejects.toBeInstanceOf(NotFoundError);
  });

  it('removes the files only after the store commits', async () => {
    const { f, id } = await issueWith(['uk']);
    const order: string[] = [];
    const deps = {
      ...f,
      store: {
        ...f.store,
        deleteVariant: async (v: string) => (order.push('commit'), f.store.deleteVariant(v)),
      },
      coverStore: {
        ...f.coverStore,
        removeVariant: async (v: string) => (order.push('remove'), f.coverStore.removeVariant(v)),
      },
    };
    await deleteVariant(deps, id('uk'));
    expect(order).toEqual(['commit', 'remove']);
  });

  it('still succeeds when removing the files fails, and logs it for the sweep', async () => {
    const { f, id } = await issueWith(['uk']);
    f.coverStore.control.failRemove = true;
    const events: string[] = [];
    expect(await deleteVariant({ ...f, log: { event: (name) => events.push(name) } }, id('uk'))).toEqual({
      issueDeleted: true,
    });
    expect(events).toEqual(['issues.cover.remove.failed']);
  });
});
