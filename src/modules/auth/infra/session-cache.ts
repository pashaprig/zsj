import type { SessionStore, StoredSession } from '../application/ports';
import type { SessionRepository } from './session-repository';

const GLOBAL_KEY = Symbol.for('zsj.auth.sessionCache');
type SessionCache = Map<string, StoredSession>;
type WithCache = typeof globalThis & { [GLOBAL_KEY]?: SessionCache };

/**
 * One cache per process on globalThis, so every module instance Next.js loads (route handlers,
 * server actions, pages) sees the same sessions (sad.md §11 risk 3).
 */
export function processSessionCache(): SessionCache {
  const g = globalThis as WithCache;
  return (g[GLOBAL_KEY] ??= new Map());
}

/** SessionStore: writes go to the database first, then the cache; reads come from the cache only. */
export function createSessionStore(repo: SessionRepository, cache: SessionCache = processSessionCache()): SessionStore {
  return {
    async insert(record) {
      await repo.insert(record);
      cache.set(record.tokenHmac, record);
    },
    findByTokenHmac: (tokenHmac) => cache.get(tokenHmac),
    async deleteByTokenHmac(tokenHmac) {
      await repo.deleteByTokenHmac(tokenHmac);
      cache.delete(tokenHmac);
    },
    async deleteExpired(now) {
      await repo.deleteExpired(now);
      for (const [k, r] of cache) if (r.expiresAt.getTime() <= now.getTime()) cache.delete(k);
    },
  };
}

/** Startup warm-up (sad.md §6 flow 5): only live rows opened under the current stored password value. */
export async function warmSessionCache(
  repo: SessionRepository,
  currentFingerprint: string,
  now: Date,
  cache: SessionCache = processSessionCache(),
): Promise<void> {
  const live = await repo.loadLive(now);
  cache.clear();
  for (const r of live) if (r.passwordFingerprint === currentFingerprint) cache.set(r.tokenHmac, r);
}
