import { afterAll, beforeEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestDb } from '../../../../tests/helpers/db';
import { seedAdminSession } from '../../../../tests/helpers/auth-session';
import type { StoredSession } from '../application/ports';
import { sessionExpiry } from '../domain/session';
import { createSessionStore, warmSessionCache } from './session-cache';
import { createSessionRepository } from './session-repository';

const DAY = 24 * 60 * 60_000;
const NOW = new Date('2026-11-28T12:00:00Z');
const SECRET = 'x'.repeat(32);

describe('session repository + in-process cache (AC-10, AC-11)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.close();
  });
  beforeEach(async () => {
    await t.client.exec('DELETE FROM admin_session');
  });

  const row = (tokenHmac: string, signedInAt = NOW, passwordFingerprint = 'fp-b'): StoredSession => ({
    id: crypto.randomUUID(),
    tokenHmac,
    passwordFingerprint,
    signedInAt,
    expiresAt: sessionExpiry(signedInAt),
  });
  const count = async () => (await t.client.query<{ n: number }>('SELECT count(*)::int AS n FROM admin_session')).rows[0]!.n;

  it('inserts a session and finds it from the cache without a query', async () => {
    const repo = createSessionRepository(t.db);
    const store = createSessionStore(repo, new Map());
    await store.insert(row('h1'));
    expect(await count()).toBe(1);
    const spies = [vi.spyOn(repo, 'insert'), vi.spyOn(repo, 'deleteByTokenHmac'), vi.spyOn(repo, 'deleteExpired'), vi.spyOn(repo, 'loadLive')];
    expect(store.findByTokenHmac('h1')).toMatchObject({ tokenHmac: 'h1', passwordFingerprint: 'fp-b' });
    expect(store.findByTokenHmac('nope')).toBeUndefined();
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });

  it('signs out: the row is gone and the cache forgets it; other sessions stay (AC-10)', async () => {
    const store = createSessionStore(createSessionRepository(t.db), new Map());
    await store.insert(row('a'));
    await store.insert(row('b'));
    await store.deleteByTokenHmac('a');
    expect(store.findByTokenHmac('a')).toBeUndefined();
    expect(store.findByTokenHmac('b')).toBeDefined();
    expect(await count()).toBe(1);
  });

  it('keeps the cache entry when the database delete fails (no false «signed out»)', async () => {
    const repo = createSessionRepository(t.db);
    const store = createSessionStore(repo, new Map());
    await store.insert(row('a'));
    vi.spyOn(repo, 'deleteByTokenHmac').mockRejectedValueOnce(new Error('db down'));
    await expect(store.deleteByTokenHmac('a')).rejects.toThrow('db down');
    expect(store.findByTokenHmac('a')).toBeDefined();
  });

  it('caches nothing when the insert fails', async () => {
    const store = createSessionStore(createSessionRepository(t.db), new Map());
    await store.insert(row('dup'));
    const second = { ...row('dup'), passwordFingerprint: 'other' };
    await expect(store.insert(second)).rejects.toThrow();
    expect(store.findByTokenHmac('dup')?.passwordFingerprint).toBe('fp-b');
  });

  it('deleteExpired removes only expired rows, from the table and the cache', async () => {
    const store = createSessionStore(createSessionRepository(t.db), new Map());
    await store.insert(row('old', new Date(NOW.getTime() - 7 * DAY - 1000)));
    await store.insert(row('edge', new Date(NOW.getTime() - 7 * DAY)));
    await store.insert(row('live', new Date(NOW.getTime() - DAY)));
    await store.deleteExpired(NOW);
    expect(store.findByTokenHmac('old')).toBeUndefined();
    expect(store.findByTokenHmac('edge')).toBeUndefined();
    expect(store.findByTokenHmac('live')).toBeDefined();
    expect(await count()).toBe(1);
  });

  it('warm-up loads only live rows under the current fingerprint (AC-11)', async () => {
    const repo = createSessionRepository(t.db);
    const writer = createSessionStore(repo, new Map());
    await writer.insert(row('a-live', NOW, 'fp-a'));
    await writer.insert(row('b-live', NOW, 'fp-b'));
    await writer.insert(row('b-expired', new Date(NOW.getTime() - 8 * DAY), 'fp-b'));

    const cache = new Map<string, StoredSession>([['stale', row('stale')]]);
    await warmSessionCache(repo, 'fp-b', NOW, cache);
    expect([...cache.keys()]).toEqual(['b-live']);
    const store = createSessionStore(repo, cache);
    expect(store.findByTokenHmac('b-live')?.signedInAt.getTime()).toBe(NOW.getTime());
    expect(store.findByTokenHmac('a-live')).toBeUndefined();
  });

  it('shares one cache per process between store instances by default', async () => {
    const a = createSessionStore(createSessionRepository(t.db));
    const b = createSessionStore(createSessionRepository(t.db));
    await a.insert(row('shared'));
    expect(b.findByTokenHmac('shared')).toBeDefined();
    await b.deleteByTokenHmac('shared');
    expect(a.findByTokenHmac('shared')).toBeUndefined();
  });

  it('seedAdminSession writes a row the warm-up finds under the matching configuration', async () => {
    const { cookie, row: seeded } = await seedAdminSession(t.db, { secret: SECRET, storedPasswordValue: 'stored-v1', signedInAt: NOW, token: 'tok' });
    expect(cookie).toBe(`tok.${NOW.getTime()}`);
    const cache = new Map<string, StoredSession>();
    await warmSessionCache(createSessionRepository(t.db), seeded.passwordFingerprint, NOW, cache);
    expect(cache.get(seeded.tokenHmac)?.id).toBe(seeded.id);
  });
});
