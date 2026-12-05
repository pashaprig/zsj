import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_ENDED } from '../../../../_lib/session-ended';

/**
 * The publishVariant server action (T23; AC-13, AC-14, AC-15, AC-16). Form fields: variantId, version, issueKey, lang.
 * It returns through adminAction first, publishes with { variantId, sessionId, version } (the version the page carried),
 * and leaves the page by redirect for every answer:
 *   ok -> the list of Issues: /admin/issues?year=2026&done=published&at=2026-11&lang=ru&count=80#2026-11
 *   validation_error -> <base>?notice=blocked    conflict/preview_changed -> <base>?notice=stale
 *   internal_error   -> <base>?notice=failed     not_found -> /admin/issues?...&error=publish_gone
 * A refused session returns SESSION_ENDED (AdminForm sends the Admin to sign-in) and publishes nothing.
 */
const state = vi.hoisted(() => ({
  signedIn: true,
  publish: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url });
  }),
}));

vi.mock('next/navigation', () => ({ redirect: state.redirect }));
vi.mock('../../../../_lib/guard', async () => ({
  adminAction: async (body: (s: { id: string }) => Promise<unknown>) =>
    state.signedIn ? body({ id: 'sess-1' }) : 'session_ended',
}));
vi.mock('@/modules/ingest/server', () => ({ publishVariant: state.publish }));

import { publishVariant } from './actions';

const VARIANT = '0193a3c0-0000-7000-8000-00000000000b';
const BASE = '/admin/issues/2026-11/ru/articles';
const form = () => {
  const fd = new FormData();
  fd.set('variantId', VARIANT);
  fd.set('version', 'v3');
  fd.set('issueKey', '2026-11');
  fd.set('lang', 'ru');
  return fd;
};
const caught = (p: Promise<unknown>) =>
  p.then(
    () => undefined,
    (e: unknown) => e as { url: string },
  );
const listUrl = (url: string) => new URL(url, 'http://x');

beforeEach(() => {
  state.signedIn = true;
  state.publish.mockReset();
  state.redirect.mockClear();
});

describe('publishVariant action (AC-14, AC-16)', () => {
  it('publishes exactly the confirmed version for this session', async () => {
    state.publish.mockResolvedValue({ ok: true, published: 80, issueKey: '2026-11' });
    await caught(publishVariant(undefined, form()));
    expect(state.publish).toHaveBeenCalledWith({ variantId: VARIANT, sessionId: 'sess-1', version: 'v3' });
  });

  it('no Admin session: SESSION_ENDED and nothing is published', async () => {
    state.signedIn = false;
    expect(await publishVariant(undefined, form())).toBe(SESSION_ENDED);
    expect(state.publish).not.toHaveBeenCalled();
    expect(state.redirect).not.toHaveBeenCalled();
  });

  it('ok: the list of Issues with the success notice, the count and the Issue anchor', async () => {
    state.publish.mockResolvedValue({ ok: true, published: 80, issueKey: '2026-11' });
    const err = await caught(publishVariant(undefined, form()));
    const url = listUrl(err!.url);
    expect(url.pathname).toBe('/admin/issues');
    expect(url.searchParams.get('done')).toBe('published');
    expect(url.searchParams.get('at')).toBe('2026-11');
    expect(url.searchParams.get('lang')).toBe('ru');
    expect(url.searchParams.get('count')).toBe('80');
    expect(url.searchParams.get('error')).toBeNull();
    expect(url.hash).toBe('#2026-11');
  });
});

describe('publishVariant action — every other answer leaves the page (AC-13, AC-14)', () => {
  it('validation_error -> SCR-09 blocked', async () => {
    state.publish.mockResolvedValue({ ok: false, code: 'validation_error', untagged: [], seo: [] });
    expect(await caught(publishVariant(undefined, form()))).toMatchObject({ url: `${BASE}?notice=blocked` });
  });

  it('conflict / preview_changed -> SCR-09 stale', async () => {
    state.publish.mockResolvedValue({ ok: false, code: 'conflict', reason: 'preview_changed' });
    expect(await caught(publishVariant(undefined, form()))).toMatchObject({ url: `${BASE}?notice=stale` });
  });

  it('internal_error -> SCR-09 failed', async () => {
    state.publish.mockResolvedValue({ ok: false, code: 'internal_error' });
    expect(await caught(publishVariant(undefined, form()))).toMatchObject({ url: `${BASE}?notice=failed` });
  });

  it('not_found -> the list of Issues with the gone-after-publish error, no success notice', async () => {
    state.publish.mockResolvedValue({ ok: false, code: 'not_found' });
    const url = listUrl((await caught(publishVariant(undefined, form())))!.url);
    expect(url.pathname).toBe('/admin/issues');
    expect(url.searchParams.get('error')).toBe('publish_gone');
    expect(url.searchParams.get('done')).toBeNull();
  });
});

describe('admin guard covers the action (AC-16)', () => {
  it('publishVariant returns through adminAction first', () => {
    const text = readFileSync(
      path.resolve(process.cwd(), 'src/app/admin/issues/[key]/[lang]/articles/actions.ts'),
      'utf8',
    );
    expect(text).toMatch(/export async function publishVariant\([^)]*\)[^{]*\{\s*return adminAction\(/);
  });
});
