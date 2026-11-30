import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { testAuthConfig } from '../../../tests/helpers/auth-config';
import { createTestDb } from '../../../tests/helpers/db';

/**
 * sad.md §11 risk 3 (review 2026-11-28 F11): Next.js loads the auth module once per bundle — the
 * sign-out action and the Admin page may hold different copies. Through the public API, a sign-out in
 * one copy must end the same cookie at once in another, via the process-wide instance and cache.
 */
const state = vi.hoisted(() => ({
  db: undefined as unknown,
  env: {} as Record<string, string | undefined>,
}));
vi.mock('@/shared/db', () => ({ getDb: () => state.db }));
vi.mock('@/shared/env', () => ({ getEnv: () => state.env }));

const PASSWORD = 'correct horse battery';
const GLOBALS = ['zsj.auth.instance', 'zsj.auth.sessionCache', 'zsj.auth.attempts'].map((k) => Symbol.for(k));

async function loadAuthCopy(): Promise<typeof import('@/modules/auth')> {
  vi.resetModules();
  return import('@/modules/auth');
}

describe('auth public API across module copies (AC-10, sad.md §11 risk 3)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  beforeAll(async () => {
    t = await createTestDb();
    state.db = t.db;
    const { env } = await testAuthConfig({ password: PASSWORD });
    state.env = { ...env, NODE_ENV: 'test' };
  });
  afterAll(async () => {
    for (const k of GLOBALS) delete (globalThis as Record<symbol, unknown>)[k];
    await t.close();
  });
  beforeEach(async () => {
    for (const k of GLOBALS) delete (globalThis as Record<symbol, unknown>)[k];
    await t.client.exec('DELETE FROM admin_session');
  });

  it('a session opened in one copy is valid in another, and «Вийти» in one ends it in the other at once', async () => {
    const action = await loadAuthCopy();
    const page = await loadAuthCopy();
    expect(page.signIn).not.toBe(action.signIn);

    const result = await action.signIn({ password: PASSWORD, rawAddress: '203.0.113.5' });
    if (result.kind !== 'ok') throw new Error(`expected ok, got ${result.kind}`);
    expect(page.checkSession(result.cookieValue).kind).toBe('valid');

    await action.signOut(result.cookieValue);
    expect(page.checkSession(result.cookieValue)).toEqual({ kind: 'none' });
    expect(action.checkSession(result.cookieValue)).toEqual({ kind: 'none' });
  });
});
