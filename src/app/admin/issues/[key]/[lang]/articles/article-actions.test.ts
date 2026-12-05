import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_ENDED } from '../../../../_lib/session-ended';
import { listAddress } from '../../../_lib/list-address';

/**
 * SCR-10 actions (T22; AC-11, AC-13b, AC-15, AC-19, AC-20, AC-16). Extends T21's correctPreview with the per-block ops.
 * Each block is a form posting hidden variantId, version, issueKey, lang, ref, op plus:
 *   edit_title: title                       edit_text: blockKind[] + blockText[] (parallel, in order; emptied blocks dropped)
 *   set_tags:   tag[] (repeated)            set_seo:   seoTitle, seoDescription
 *   set_match:  articleId ('' = «Нова стаття (без попередньої)» -> null)
 *   split:      atBlock (number)            exclude:   excluded ('1' | '0') [+ returnTo='list' from SCR-10]
 * `split` (and `exclude` with returnTo=list) that succeed leave for SCR-09 at the row: `<base>#<ref>`.
 * A validation_error / match_taken result is returned to the form untouched; preview_changed -> ?notice=stale;
 * not_found -> the list of Issues «variant_gone». `suggestTags(variantId, text)` goes through adminAction first.
 */
const state = vi.hoisted(() => ({
  signedIn: true,
  correct: vi.fn(),
  suggest: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url });
  }),
}));

vi.mock('next/navigation', () => ({ redirect: state.redirect }));
vi.mock('../../../../_lib/guard', async () => ({
  adminAction: async (body: (s: { id: string }) => Promise<unknown>) =>
    state.signedIn ? body({ id: 'sess-1' }) : 'session_ended',
}));
vi.mock('@/modules/ingest/server', () => ({ correctPreview: state.correct, suggestTags: state.suggest }));

import { correctPreview, suggestTags } from './actions';

const VARIANT = '0193a3c0-0000-7000-8000-00000000000b';
const BASE = '/admin/issues/2026-11/ru/articles';
const form = (fields: Record<string, string | string[]>) => {
  const fd = new FormData();
  const base = { variantId: VARIANT, version: 'v1', issueKey: '2026-11', lang: 'ru', ref: 'r2', ...fields };
  for (const [k, v] of Object.entries(base)) for (const one of Array.isArray(v) ? v : [v]) fd.append(k, one);
  return fd;
};
const caught = (p: Promise<unknown>) =>
  p.then(
    () => undefined,
    (e: unknown) => e as { url?: string },
  );
const applied = () => state.correct.mock.calls[0]![0] as { correction: unknown; version: string; sessionId: string; variantId: string };

beforeEach(() => {
  state.signedIn = true;
  state.correct.mockReset();
  state.correct.mockResolvedValue({ ok: true, version: 'v2' });
  state.suggest.mockReset();
  state.suggest.mockResolvedValue(['Бронхит']);
  state.redirect.mockClear();
});

describe('correctPreview — per-block ops (AC-11, AC-13b, AC-15, AC-19)', () => {
  it('edit_title', async () => {
    await correctPreview(undefined, form({ op: 'edit_title', title: 'Новая назва' }));
    expect(applied()).toMatchObject({
      variantId: VARIANT,
      sessionId: 'sess-1',
      version: 'v1',
      correction: { op: 'edit_title', ref: 'r2', title: 'Новая назва' },
    });
  });

  it('edit_text sends the whole body in order with block kinds, dropping an emptied block', async () => {
    await correctPreview(
      undefined,
      form({
        op: 'edit_text',
        blockKind: ['paragraph', 'subheading', 'paragraph', 'paragraph'],
        blockText: ['Первый', 'Подзаголовок', '   ', '<b>Третий</b>'],
      }),
    );
    expect(applied().correction).toEqual({
      op: 'edit_text',
      ref: 'r2',
      body: [
        { kind: 'paragraph', text: 'Первый' },
        { kind: 'subheading', text: 'Подзаголовок' },
        { kind: 'paragraph', text: '<b>Третий</b>' },
      ],
    });
  });

  it('set_tags sends the tags as given, in order', async () => {
    await correctPreview(undefined, form({ op: 'set_tags', tag: ['Бронхит', 'Кашель'] }));
    expect(applied().correction).toEqual({ op: 'set_tags', ref: 'r2', tags: ['Бронхит', 'Кашель'] });
  });

  it('set_tags with no tag field removes every tag', async () => {
    await correctPreview(undefined, form({ op: 'set_tags' }));
    expect(applied().correction).toEqual({ op: 'set_tags', ref: 'r2', tags: [] });
  });

  it('set_seo sends both fields untrimmed-by-length (the domain judges the limits)', async () => {
    await correctPreview(undefined, form({ op: 'set_seo', seoTitle: 'Назва', seoDescription: 'о'.repeat(161) }));
    expect(applied().correction).toEqual({
      op: 'set_seo',
      ref: 'r2',
      seoTitle: 'Назва',
      seoDescription: 'о'.repeat(161),
    });
  });

  it('set_match with an earlier article, and with «Нова стаття» (empty) as null', async () => {
    await correctPreview(undefined, form({ op: 'set_match', articleId: 'old-1' }));
    expect(applied().correction).toEqual({ op: 'set_match', ref: 'r2', articleId: 'old-1' });
    state.correct.mockClear();
    await correctPreview(undefined, form({ op: 'set_match', articleId: '' }));
    expect(applied().correction).toEqual({ op: 'set_match', ref: 'r2', articleId: null });
  });

  it('no Admin session: SESSION_ENDED and nothing is applied, for every new op', async () => {
    state.signedIn = false;
    for (const op of ['edit_title', 'edit_text', 'set_tags', 'set_seo', 'set_match', 'split']) {
      expect(await correctPreview(undefined, form({ op, atBlock: '1' })), op).toBe(SESSION_ENDED);
    }
    expect(state.correct).not.toHaveBeenCalled();
  });
});

describe('correctPreview — leaving the page (AC-11)', () => {
  it('split: applies { op: split, atBlock } and returns to SCR-09 at the row', async () => {
    const err = await caught(correctPreview(undefined, form({ op: 'split', atBlock: '2' })));
    expect(applied().correction).toEqual({ op: 'split', ref: 'r2', atBlock: 2 });
    expect(err?.url).toMatch(new RegExp(`^${BASE}#.+`));
    expect(err?.url).not.toContain('notice');
  });

  it('exclude from SCR-10 (returnTo=list) returns to SCR-09 at the row', async () => {
    const err = await caught(correctPreview(undefined, form({ op: 'exclude', excluded: '1', returnTo: 'list' })));
    expect(applied().correction).toEqual({ op: 'exclude', ref: 'r2', excluded: true });
    expect(err?.url).toMatch(new RegExp(`^${BASE}#.+`));
  });

  it('exclude without returnTo (SCR-09) stays in place — T21 behaviour', async () => {
    await correctPreview(undefined, form({ op: 'exclude', excluded: '1' }));
    expect(state.redirect).not.toHaveBeenCalled();
  });

  it('a split that fails validation does not leave the page', async () => {
    state.correct.mockResolvedValue({ ok: false, code: 'validation_error', version: null, errors: [] });
    await correctPreview(undefined, form({ op: 'split', atBlock: '2' }));
    expect(state.redirect).not.toHaveBeenCalled();
  });

  it('the other saves keep the Admin here: no redirect', async () => {
    await correctPreview(undefined, form({ op: 'edit_title', title: 'Т' }));
    await correctPreview(undefined, form({ op: 'set_tags', tag: ['А'] }));
    expect(state.redirect).not.toHaveBeenCalled();
  });
});

describe('correctPreview — answers for the block (AC-13b, AC-15, AC-20)', () => {
  it('a seo validation_error with its saved version is returned as it is', async () => {
    const answer = {
      ok: false,
      code: 'validation_error',
      version: 'v2',
      errors: [{ ref: 'r2', title: 'Т', field: 'seo_description', rule: 'length' }],
    };
    state.correct.mockResolvedValue(answer);
    expect(await correctPreview(undefined, form({ op: 'set_seo', seoTitle: 'Н', seoDescription: '' }))).toEqual(answer);
  });

  it('the issue-number refusal of a tag is returned as it is', async () => {
    const answer = {
      ok: false,
      code: 'validation_error',
      version: 'v2',
      errors: [{ ref: 'r2', title: 'Т', field: 'tags', rule: 'issue_number', tag: '№11' }],
    };
    state.correct.mockResolvedValue(answer);
    expect(await correctPreview(undefined, form({ op: 'set_tags', tag: ['№11'] }))).toEqual(answer);
  });

  it('match_taken is returned with the holder', async () => {
    const answer = { ok: false, code: 'conflict', reason: 'match_taken', heldBy: { ref: 'r3', title: 'Кашель у детей' } };
    state.correct.mockResolvedValue(answer);
    expect(await correctPreview(undefined, form({ op: 'set_match', articleId: 'old-2' }))).toEqual(answer);
    expect(state.redirect).not.toHaveBeenCalled();
  });

  it('preview_changed from a block: SCR-09 with ?notice=stale', async () => {
    state.correct.mockResolvedValue({ ok: false, code: 'conflict', reason: 'preview_changed' });
    const err = await caught(correctPreview(undefined, form({ op: 'edit_title', title: 'Т' })));
    expect(err).toMatchObject({ url: `${BASE}?notice=stale` });
  });

  it('not_found from a block (variant deleted): the list of Issues «variant_gone»', async () => {
    state.correct.mockResolvedValue({ ok: false, code: 'not_found' });
    const err = await caught(correctPreview(undefined, form({ op: 'set_seo', seoTitle: 'Н', seoDescription: 'О' })));
    expect(err).toMatchObject({ url: listAddress({ at: '2026-11', error: 'variant_gone' }) });
  });
});

describe('suggestTags action (AC-13b, AC-16)', () => {
  it('asks the ingest use case for this variant and the typed text', async () => {
    expect(await suggestTags(VARIANT, 'бро')).toEqual(['Бронхит']);
    expect(state.suggest).toHaveBeenCalledWith(VARIANT, 'бро');
  });

  it('no Admin session: SESSION_ENDED and nothing is looked up', async () => {
    state.signedIn = false;
    expect(await suggestTags(VARIANT, 'бро')).toBe(SESSION_ENDED);
    expect(state.suggest).not.toHaveBeenCalled();
  });
});

describe('admin guard covers the extended action file (AC-16)', () => {
  const text = () =>
    readFileSync(path.resolve(process.cwd(), 'src/app/admin/issues/[key]/[lang]/articles/actions.ts'), 'utf8');

  it('suggestTags returns through adminAction first, and correctPreview still does', () => {
    expect(text()).toMatch(/export async function suggestTags\([^)]*\)[^{]*\{\s*return adminAction\(/);
    expect(text()).toMatch(/export async function correctPreview\([^)]*\)[^{]*\{\s*return adminAction\(/);
  });
});
