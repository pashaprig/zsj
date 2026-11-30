import { describe, expect, it } from 'vitest';
import { NotFoundError, ValidationError } from '@/shared/errors';
import { newId } from '@/shared/ids';
import { createAdminFakes, fakePicture } from './admin-fakes.test-helpers';
import { replaceCover } from './replace-cover';

const good = fakePicture();

async function published() {
  const f = createAdminFakes();
  const ru = { id: newId(), language: 'ru' as const, coverVersion: newId() };
  await f.store.createIssue({
    issue: { id: newId(), year: 2026, numberLow: 11, numberHigh: 11 },
    numbers: [11],
    variants: [ru],
  });
  const publishedAt = new Date('2026-11-01T00:00:00Z');
  f.state.variants.get(ru.id)!.publishedAt = publishedAt;
  await f.coverStore.write(ru.id, ru.coverVersion, { full: Uint8Array.of(1), thumb: Uint8Array.of(2) });
  return { f, ru, publishedAt };
}

describe('replaceCover (AC-03, AC-08)', () => {
  it('commits a new version on a published variant, then removes the old copies (AC-08)', async () => {
    const { f, ru, publishedAt } = await published();
    const order: string[] = [];
    const deps = {
      ...f,
      store: {
        ...f.store,
        replaceCoverVersion: async (id: string, v: string) => {
          order.push('commit');
          return f.store.replaceCoverVersion(id, v);
        },
      },
      coverStore: {
        ...f.coverStore,
        removeVersion: async (id: string, v: string) => {
          order.push(`remove ${v === ru.coverVersion ? 'old' : 'new'}`);
          return f.coverStore.removeVersion(id, v);
        },
      },
    };
    const replaced = await replaceCover(deps, { variantId: ru.id, cover: good });
    expect(order).toEqual(['commit', 'remove old']);
    expect(replaced).toMatchObject({ id: ru.id, language: 'ru', publishedAt });
    expect(replaced.coverVersion).not.toBe(ru.coverVersion);
    expect(f.state.variants.get(ru.id)!.coverVersion).toBe(replaced.coverVersion);
    expect(await f.coverStore.read(ru.id, ru.coverVersion, 'full')).toBeNull();
    expect(await f.coverStore.read(ru.id, replaced.coverVersion, 'full')).not.toBeNull();
  });

  it('keeps the current Cover when the picture is refused (AC-03)', async () => {
    const { f, ru } = await published();
    const err = await replaceCover(f, { variantId: ru.id, cover: fakePicture({ format: 'svg' }) }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).details).toEqual({ covers: [{ reason: 'unsupported_type' }] });
    expect(f.state.variants.get(ru.id)!.coverVersion).toBe(ru.coverVersion);
    expect([...f.state.files.keys()]).toEqual([`${ru.id}/${ru.coverVersion}`]);
    expect(f.processor.calls.process).toBe(0);
  });

  it('answers NotFound for a missing variant without processing', async () => {
    const { f } = await published();
    await expect(replaceCover(f, { variantId: newId(), cover: good })).rejects.toBeInstanceOf(NotFoundError);
    expect(f.processor.calls.process).toBe(0);
  });

  it('removes the new copies and keeps the old ones when the variant was deleted meanwhile', async () => {
    const { f, ru } = await published();
    const deps = {
      ...f,
      store: {
        ...f.store,
        replaceCoverVersion: async () => {
          throw new NotFoundError('The variant no longer exists');
        },
      },
    };
    await expect(replaceCover(deps, { variantId: ru.id, cover: good })).rejects.toBeInstanceOf(NotFoundError);
    expect([...f.state.files.keys()]).toEqual([`${ru.id}/${ru.coverVersion}`]);
  });

  it('still succeeds when removing the old copies fails (the sweep cleans up)', async () => {
    const { f, ru } = await published();
    f.coverStore.control.failRemove = true;
    const replaced = await replaceCover(f, { variantId: ru.id, cover: good });
    expect(f.state.variants.get(ru.id)!.coverVersion).toBe(replaced.coverVersion);
  });
});
