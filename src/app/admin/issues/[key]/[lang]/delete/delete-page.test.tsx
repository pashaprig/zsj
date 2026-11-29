import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IssueList } from '@/modules/issues';
import { ConflictError, NotFoundError } from '@/shared/errors';

const state = vi.hoisted(() => ({
  signedIn: true,
  listIssues: vi.fn(),
  deleteVariant: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  notFound: () => {
    throw Object.assign(new Error('NEXT_NOT_FOUND'), { notFound: true });
  },
}));
vi.mock('../../../../_lib/guard', () => ({
  SESSION_ENDED: 'session_ended',
  requireAdminPage: async (path: string) => {
    if (!state.signedIn)
      throw Object.assign(new Error('NEXT_REDIRECT'), { url: `/admin/sign-in?next=${path}` });
    return { signedInAt: new Date(0), expiresAt: new Date(1) };
  },
  adminAction: async (body: (s: unknown) => Promise<unknown>) =>
    state.signedIn ? body({ signedInAt: new Date(0), expiresAt: new Date(1) }) : 'session_ended',
}));
vi.mock('@/modules/issues/server', () => ({
  listIssues: state.listIssues,
  deleteVariant: state.deleteVariant,
}));

import { deleteVariantAction } from './actions';
import DeleteVariantPage from './page';

const UK = '0193a3c0-0000-7000-8000-00000000000a';
const RU = '0193a3c0-0000-7000-8000-00000000000b';
const LIST: IssueList = {
  years: [2026],
  openYear: 2026,
  issues: [
    {
      key: '2026-12',
      label: '№12, 2026',
      variants: { uk: { state: 'no_articles', variantId: UK, coverVersion: 'v1' }, ru: { state: 'none' } },
    },
    {
      key: '2026-11',
      label: '№11, 2026',
      variants: {
        uk: { state: 'no_articles', variantId: UK, coverVersion: 'v1' },
        ru: { state: 'published', variantId: RU, coverVersion: 'v2', articleCount: 78 },
      },
    },
  ],
};
const page = async (key: string, lang: string) =>
  renderToStaticMarkup(await DeleteVariantPage({ params: Promise.resolve({ key, lang }) }));
const form = (variantId: string) => {
  const fd = new FormData();
  fd.set('variantId', variantId);
  return fd;
};

beforeEach(() => {
  state.signedIn = true;
  state.listIssues.mockReset();
  state.listIssues.mockResolvedValue(LIST);
  state.deleteVariant.mockReset();
});

describe('deleteVariantAction — the guarded server action (AC-09, AC-10, AC-12)', () => {
  it('refuses without a session and deletes nothing', async () => {
    state.signedIn = false;
    expect(await deleteVariantAction(undefined, form(UK))).toBe('session_ended');
    expect(state.deleteVariant).not.toHaveBeenCalled();
  });

  it('returns the DeleteVariantResult shapes', async () => {
    state.deleteVariant.mockResolvedValueOnce({ issueDeleted: true });
    expect(await deleteVariantAction(undefined, form(UK))).toEqual({ ok: true, issueDeleted: true });
    expect(state.deleteVariant).toHaveBeenCalledWith(UK, undefined);

    state.deleteVariant.mockRejectedValueOnce(new ConflictError('x', { reason: 'variant_published' }));
    expect(await deleteVariantAction(undefined, form(RU))).toEqual({
      ok: false,
      code: 'conflict',
      reason: 'variant_published',
    });

    state.deleteVariant.mockRejectedValueOnce(new NotFoundError());
    expect(await deleteVariantAction(undefined, form(UK))).toEqual({ ok: false, code: 'not_found' });
  });

  it('passes on what the Admin confirmed and answers issue_changed when it no longer holds (review F12)', async () => {
    const fd = form(UK);
    fd.set('lastVariant', '1');
    state.deleteVariant.mockResolvedValueOnce({ issueDeleted: true });
    await deleteVariantAction(undefined, fd);
    expect(state.deleteVariant).toHaveBeenCalledWith(UK, { issueDeleted: true });

    const one = form(UK);
    one.set('lastVariant', '0');
    state.deleteVariant.mockRejectedValueOnce(new ConflictError('x', { reason: 'issue_changed' }));
    expect(await deleteVariantAction(undefined, one)).toEqual({ ok: false, code: 'conflict', reason: 'issue_changed' });
    expect(state.deleteVariant).toHaveBeenLastCalledWith(UK, { issueDeleted: false });
  });

  it('answers not_found for a missing variant id without calling the use case', async () => {
    expect(await deleteVariantAction(undefined, new FormData())).toEqual({ ok: false, code: 'not_found' });
    expect(state.deleteVariant).not.toHaveBeenCalled();
  });
});

describe('SCR-05 delete confirmation', () => {
  it('the only variant: the Issue goes with it, «Так, видалити номер»', async () => {
    const html = await page('2026-12', 'uk');
    expect(html).toContain('Видалити №12, 2026?');
    expect(html).toContain('Це остання версія номера');
    expect(html).toContain('Так, видалити номер');
    expect(html).toContain(`name="variantId" value="${UK}"`);
    expect(html).toContain('name="lastVariant" value="1"');
    expect(html).toContain(`src="/admin/covers/${UK}/thumb?v=v1"`);
    expect(html).toContain('href="/admin/issues?year=2026#2026-12"');
  });

  it('one of two: only this variant goes, the other one does not change', async () => {
    const html = await page('2026-11', 'uk');
    expect(html).toContain('Видалити українську версію №11, 2026?');
    expect(html).toContain('Буде видалено лише цю версію та її обкладинку. Російська версія не зміниться.');
    expect(html).toContain('Так, видалити версію');
    expect(html).toContain('name="lastVariant" value="0"');
  });

  it('refused — published: the refusal in place of the question, no delete form (AC-10)', async () => {
    const html = await page('2026-11', 'ru');
    expect(html).toContain('Цю версію не можна видалити');
    expect(html).not.toContain('name="variantId"');
    expect(html).toContain('До номерів');
  });

  it('page not found for a missing variant', async () => {
    await expect(page('2026-12', 'ru')).rejects.toMatchObject({ notFound: true });
  });
});
