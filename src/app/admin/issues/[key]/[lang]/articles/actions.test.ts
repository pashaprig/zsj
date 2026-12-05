import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_ENDED } from '../../../../_lib/session-ended';
import { listAddress } from '../../../_lib/list-address';

/**
 * SCR-09 correction action (T21; AC-11, AC-16). Contract the page's row forms rely on: a form posts hidden
 * fields to `correctPreview(previous, formData)` (AdminForm style, like deleteVariantAction):
 *   variantId, version (the page's), issueKey, lang, op ('join_previous' | 'exclude'), ref,
 *   and for `exclude` also excluded ('1' = «Виключити», '0' = «Повернути»).
 * It returns through adminAction first (no session -> SESSION_ENDED, nothing applied), applies the correction
 * with the session id, and maps `preview_changed` to `?notice=stale` on the same address and `not_found` to
 * the list of Issues' «variant_gone» notice (SCR-07).
 */
const state = vi.hoisted(() => ({
  signedIn: true,
  correct: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url });
  }),
}));

vi.mock('next/navigation', () => ({ redirect: state.redirect }));
vi.mock('../../../../_lib/guard', async () => ({
  adminAction: async (body: (s: { id: string }) => Promise<unknown>) =>
    state.signedIn ? body({ id: 'sess-1' }) : 'session_ended',
}));
vi.mock('@/modules/ingest/server', () => ({ correctPreview: state.correct }));

import { correctPreview } from './actions';

const VARIANT = '0193a3c0-0000-7000-8000-00000000000b';
const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  const base = { variantId: VARIANT, version: 'v1', issueKey: '2026-11', lang: 'ru', ...fields };
  for (const [k, v] of Object.entries(base)) fd.set(k, v);
  return fd;
};
const caught = (p: Promise<unknown>) =>
  p.then(
    () => undefined,
    (e: unknown) => e as { url?: string },
  );

beforeEach(() => {
  state.signedIn = true;
  state.correct.mockReset();
  state.correct.mockResolvedValue({ ok: true, version: 'v2' });
  state.redirect.mockClear();
});

describe('correctPreview action (AC-11, AC-16)', () => {
  it('no Admin session: SESSION_ENDED and nothing is applied', async () => {
    state.signedIn = false;
    const result = await correctPreview(undefined, form({ op: 'exclude', ref: 'r3', excluded: '1' }));
    expect(result).toBe(SESSION_ENDED);
    expect(state.correct).not.toHaveBeenCalled();
  });

  it('exclude: applies { op: exclude, excluded: true } to this session’s preview with the page version', async () => {
    await correctPreview(undefined, form({ op: 'exclude', ref: 'r3', excluded: '1' }));
    expect(state.correct).toHaveBeenCalledTimes(1);
    expect(state.correct).toHaveBeenCalledWith({
      variantId: VARIANT,
      sessionId: 'sess-1',
      version: 'v1',
      correction: { op: 'exclude', ref: 'r3', excluded: true },
    });
  });

  it('«Повернути» sends excluded=0 and applies excluded: false', async () => {
    await correctPreview(undefined, form({ op: 'exclude', ref: 'r1', excluded: '0' }));
    expect(state.correct.mock.calls[0]![0].correction).toEqual({ op: 'exclude', ref: 'r1', excluded: false });
  });

  it('join_previous: applies { op: join_previous, ref }', async () => {
    await correctPreview(undefined, form({ op: 'join_previous', ref: 'r2' }));
    expect(state.correct.mock.calls[0]![0]).toMatchObject({
      version: 'v1',
      correction: { op: 'join_previous', ref: 'r2' },
    });
  });

  it('success: the page re-renders in place — no redirect, not SESSION_ENDED', async () => {
    const result = await correctPreview(undefined, form({ op: 'exclude', ref: 'r3', excluded: '1' }));
    expect(state.redirect).not.toHaveBeenCalled();
    expect(result).not.toBe(SESSION_ENDED);
  });

  it('conflict / preview_changed: back to the same address with ?notice=stale', async () => {
    state.correct.mockResolvedValue({ ok: false, code: 'conflict', reason: 'preview_changed' });
    const err = await caught(correctPreview(undefined, form({ op: 'join_previous', ref: 'r2' })));
    expect(err).toMatchObject({ url: '/admin/issues/2026-11/ru/articles?notice=stale' });
  });

  it('not_found (variant deleted meanwhile): the list of Issues with the «variant_gone» notice (SCR-07)', async () => {
    state.correct.mockResolvedValue({ ok: false, code: 'not_found' });
    const err = await caught(correctPreview(undefined, form({ op: 'exclude', ref: 'r3', excluded: '1' })));
    expect(err).toMatchObject({ url: listAddress({ at: '2026-11', error: 'variant_gone' }) });
  });

  it('an unknown op or a missing ref applies nothing', async () => {
    await caught(correctPreview(undefined, form({ op: 'delete_everything', ref: 'r3' })));
    await caught(correctPreview(undefined, form({ op: 'exclude', excluded: '1' })));
    expect(state.correct).not.toHaveBeenCalled();
  });
});

describe('admin guard covers the new action file (AC-16)', () => {
  const text = () =>
    readFileSync(path.resolve(process.cwd(), 'src/app/admin/issues/[key]/[lang]/articles/actions.ts'), 'utf8');

  it('actions.ts is a use-server file and every export returns through adminAction first', () => {
    // tests/admin-guard.test.ts walks the tree and checks this very file; here only that it is there and shaped for it.
    expect(text()).toMatch(/^(\s*\/\*[\s\S]*?\*\/\s*|\s*\/\/.*\n)*\s*['"]use server['"]/);
    expect(text()).toMatch(/export async function correctPreview\([^)]*\)[^{]*\{\s*return adminAction\(/);
  });
});
