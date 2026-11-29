import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  sameOrigin: true,
  headers: new Map<string, string>(),
  setCookie: vi.fn(),
  signIn: vi.fn(),
  nodeEnv: 'production' as string,
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({ set: state.setCookie, get: () => undefined }),
  headers: async () => ({ get: (n: string) => state.headers.get(n.toLowerCase()) ?? null }),
}));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url });
  },
}));
vi.mock('@/modules/auth', async (importOriginal) => {
  const { SESSION_COOKIE_GRACE_MS } = await importOriginal<typeof import('@/modules/auth')>();
  return { SESSION_COOKIE_NAME: 'zsj_admin', SESSION_COOKIE_GRACE_MS, signIn: state.signIn };
});
vi.mock('@/shared/env', () => ({ getEnv: () => ({ NODE_ENV: state.nodeEnv }) }));
vi.mock('../_lib/guard', () => ({ requireSameOrigin: async () => state.sameOrigin }));

import { INITIAL_SIGN_IN_STATE } from './form-state';
import { signInAction } from './actions';

function form(password: string, next = '/admin/issues') {
  const f = new FormData();
  f.set('password', password);
  f.set('next', next);
  return f;
}

beforeEach(() => {
  state.sameOrigin = true;
  state.headers = new Map([['x-real-ip', '203.0.113.5']]);
  state.setCookie.mockReset();
  state.signIn.mockReset();
  state.nodeEnv = 'production';
});

describe('signInAction', () => {
  it('shows «unavailable» instead of crashing when sign-in throws (a database error, review F8)', async () => {
    state.signIn.mockRejectedValue(new Error('db down'));
    expect(await signInAction(INITIAL_SIGN_IN_STATE, form('correct horse battery'))).toEqual({
      kind: 'unavailable',
    });
    expect(state.setCookie).not.toHaveBeenCalled();
  });

  it('sets the zsj_admin cookie and redirects to the safe target on success (AC-01)', async () => {
    const expiresAt = new Date('2026-12-05T12:00:00Z');
    state.signIn.mockResolvedValue({
      kind: 'ok',
      cookieValue: 'tok.1',
      expiresAt,
      returnTo: '/admin/issues',
    });
    const err = await signInAction(INITIAL_SIGN_IN_STATE, form('correct horse battery')).catch((e) => e);
    expect(err.url).toBe('/admin/issues');
    expect(state.signIn).toHaveBeenCalledWith({
      password: 'correct horse battery',
      rawAddress: '203.0.113.5',
      next: '/admin/issues',
    });
    expect(state.setCookie).toHaveBeenCalledWith('zsj_admin', 'tok.1', {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/admin',
      expires: new Date(expiresAt.getTime() + 30 * 24 * 60 * 60_000),
    });
  });

  it('lets the cookie outlive the session, so an expired session reaches the page as «expired» (AC-09, review F5)', async () => {
    const expiresAt = new Date('2026-12-05T12:00:00Z');
    state.signIn.mockResolvedValue({ kind: 'ok', cookieValue: 'tok.1', expiresAt, returnTo: '/admin' });
    await signInAction(INITIAL_SIGN_IN_STATE, form('correct horse battery')).catch(() => undefined);
    const options = state.setCookie.mock.calls[0]![2] as { expires: Date };
    expect(options.expires.getTime()).toBeGreaterThan(expiresAt.getTime());
  });

  it('sets the cookie without Secure outside production', async () => {
    state.nodeEnv = 'development';
    state.signIn.mockResolvedValue({
      kind: 'ok',
      cookieValue: 'tok.1',
      expiresAt: new Date(),
      returnTo: '/admin',
    });
    await signInAction(INITIAL_SIGN_IN_STATE, form('correct horse battery')).catch(() => undefined);
    expect(state.setCookie.mock.calls[0]![2].secure).toBe(false);
  });

  it.each([
    [{ kind: 'empty' }, { kind: 'empty' }],
    [{ kind: 'wrong', pauseStarted: false }, { kind: 'wrong' }],
    [{ kind: 'wrong', pauseStarted: true }, { kind: 'pause_started' }],
    [
      { kind: 'paused', minutesLeft: 7 },
      { kind: 'paused', minutesLeft: 7 },
    ],
    [{ kind: 'unavailable' }, { kind: 'unavailable' }],
  ])('maps %o to the form state %o and sets no cookie (AC-02, AC-03, AC-07)', async (result, expected) => {
    state.signIn.mockResolvedValue(result);
    expect(await signInAction(INITIAL_SIGN_IN_STATE, form('whatever pw'))).toEqual(expected);
    expect(state.setCookie).not.toHaveBeenCalled();
  });

  it('never returns the typed password', async () => {
    state.signIn.mockResolvedValue({ kind: 'wrong', pauseStarted: false });
    expect(JSON.stringify(await signInAction(INITIAL_SIGN_IN_STATE, form('typed-secret-pw')))).not.toContain(
      'typed-secret-pw',
    );
  });

  it('refuses a cross-site post without counting an attempt', async () => {
    state.sameOrigin = false;
    expect(await signInAction(INITIAL_SIGN_IN_STATE, form('correct horse battery'))).toEqual(
      INITIAL_SIGN_IN_STATE,
    );
    expect(state.signIn).not.toHaveBeenCalled();
  });

  it('passes a missing X-Real-IP as undefined', async () => {
    state.headers = new Map();
    state.signIn.mockResolvedValue({ kind: 'wrong', pauseStarted: false });
    await signInAction(INITIAL_SIGN_IN_STATE, form('whatever pw'));
    expect(state.signIn.mock.calls[0]![0].rawAddress).toBeUndefined();
  });
});
