import { describe, expect, it } from 'vitest';
import { ConflictError, ValidationError } from '@/shared/errors';
import { newId } from '@/shared/ids';
import { createAdminFakes, fakePicture } from './admin-fakes.test-helpers';
import { createIssue, type CreateIssueInput } from './create-issue';

const good = fakePicture();
const input = (over: Partial<CreateIssueInput> = {}): CreateIssueInput => ({
  year: '2026',
  number: '11',
  languages: ['uk'],
  covers: { uk: good },
  ...over,
});

async function rejection(p: Promise<unknown>) {
  return p.then(
    () => {
      throw new Error('expected a rejection');
    },
    (e: unknown) => e,
  );
}

describe('createIssue (AC-01–AC-04)', () => {
  it('creates the Issue with a variant per chosen language, each with its Cover, unpublished (AC-01)', async () => {
    const f = createAdminFakes();
    const created = await createIssue(f, input({ number: '7–8', languages: ['uk', 'ru'], covers: { uk: good, ru: good } }));
    expect(created).toMatchObject({ year: 2026, numberLow: 7, numberHigh: 8 });
    expect(created.variants.map((v) => [v.language, v.publishedAt])).toEqual([
      ['uk', null],
      ['ru', null],
    ]);
    for (const v of created.variants) {
      expect(await f.coverStore.read(v.id, v.coverVersion, 'full')).not.toBeNull();
      expect(await f.coverStore.read(v.id, v.coverVersion, 'thumb')).not.toBeNull();
    }
    expect(await f.store.findHolder(2026, [7, 8])).toEqual({ year: 2026, low: 7, high: 8 });
  });

  it('returns every field and picture error together and writes nothing (AC-02, AC-03)', async () => {
    const f = createAdminFakes();
    const err = await rejection(
      createIssue(
        f,
        input({
          year: '2001',
          number: '25',
          languages: ['uk', 'ru'],
          covers: { uk: fakePicture({ format: 'gif' }) },
        }),
      ),
    );
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).details).toEqual({
      fields: [
        { field: 'year', rule: 'year_range' },
        { field: 'number', rule: 'number_format' },
      ],
      covers: [
        { language: 'uk', reason: 'unsupported_type' },
        { language: 'ru', reason: 'cover_required' },
      ],
    });
    expect(f.processor.calls.process).toBe(0);
    expect(f.state.issues.size + f.state.files.size).toBe(0);
  });

  it('lists only the bad picture when the other is good', async () => {
    const f = createAdminFakes();
    const err = await rejection(
      createIssue(
        f,
        input({ languages: ['uk', 'ru'], covers: { uk: good, ru: fakePicture({ width: 500, height: 400 }) } }),
      ),
    );
    expect((err as ValidationError).details).toEqual({
      fields: [],
      covers: [{ language: 'ru', reason: 'side_too_short' }],
    });
    expect(f.state.files.size).toBe(0);
  });

  it('reports no language chosen, and ignores a picture for a language not chosen', async () => {
    const f = createAdminFakes();
    const err = await rejection(createIssue(f, input({ languages: [], covers: { uk: good } })));
    expect((err as ValidationError).details).toEqual({
      fields: [{ field: 'languages', rule: 'language_required' }],
      covers: [],
    });

    const created = await createIssue(f, input({ languages: ['ru'], covers: { uk: good, ru: good } }));
    expect(created.variants.map((v) => v.language)).toEqual(['ru']);
    expect(f.processor.calls.process).toBe(1);
  });

  it('answers a held number with the holder key before processing any Cover (AC-04)', async () => {
    const f = createAdminFakes();
    await createIssue(f, input({ number: '8' }));
    const before = f.processor.calls.process;
    const err = await rejection(createIssue(f, input({ number: '7-8' })));
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as ConflictError).details).toEqual({ reason: 'issue_exists', holder_key: '2026-08' });
    expect(f.processor.calls.process).toBe(before);
  });

  it('removes the copies it wrote when the insert loses a race (a double send)', async () => {
    const f = createAdminFakes();
    const racing = { ...f, store: { ...f.store, findHolder: async () => null } };
    await f.store.createIssue({
      issue: { id: newId(), year: 2026, numberLow: 11, numberHigh: 11 },
      numbers: [11],
      variants: [],
    });
    const err = await rejection(createIssue(racing, input({ languages: ['uk', 'ru'], covers: { uk: good, ru: good } })));
    expect((err as ConflictError).details).toEqual({ reason: 'issue_exists', holder_key: '2026-11' });
    expect(f.processor.calls.process).toBe(2);
    expect(f.state.files.size).toBe(0);
  });

  it('removes the first Cover when processing the second one fails, and rethrows', async () => {
    const f = createAdminFakes();
    f.processor.control.failProcessOnCall = 2;
    await expect(
      createIssue(f, input({ languages: ['uk', 'ru'], covers: { uk: good, ru: good } })),
    ).rejects.toThrow('processing failed');
    expect(f.state.files.size).toBe(0);
    expect(f.state.issues.size).toBe(0);
  });

  it('reports an unreadable picture', async () => {
    const f = createAdminFakes();
    const err = await rejection(createIssue(f, input({ covers: { uk: new Uint8Array([1, 2, 3]) } })));
    expect((err as ValidationError).details).toEqual({ fields: [], covers: [{ language: 'uk', reason: 'unreadable' }] });
  });

  it('treats an empty file as no picture', async () => {
    const f = createAdminFakes();
    const err = await rejection(createIssue(f, input({ covers: { uk: new Uint8Array() } })));
    expect((err as ValidationError).details).toEqual({
      fields: [],
      covers: [{ language: 'uk', reason: 'cover_required' }],
    });
  });
});
