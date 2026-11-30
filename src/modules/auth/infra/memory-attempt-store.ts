import type { AttemptStore, Clock } from '../application/ports';
import { ATTEMPT_WINDOW_MS, type AttemptState } from '../domain/pause';

const GLOBAL_KEY = Symbol.for('zsj.auth.attempts');
type WithAttempts = typeof globalThis & { [GLOBAL_KEY]?: Map<string, AttemptState> };

/** One map per process — survives Next.js dev reloads of this module, not a restart (accepted, sad.md §11). */
function processMap(): Map<string, AttemptState> {
  const g = globalThis as WithAttempts;
  return (g[GLOBAL_KEY] ??= new Map());
}

/** In-memory AttemptStore; finished entries (window and pause over) are dropped on each write. */
export function createMemoryAttemptStore(clock: Clock, map: Map<string, AttemptState> = processMap()): AttemptStore {
  const isOver = (s: AttemptState, now: number) =>
    (s.pausedUntil === undefined || s.pausedUntil <= now) && s.wrongAt.every((t) => now - t >= ATTEMPT_WINDOW_MS);
  return {
    get: (key) => map.get(key),
    set(key, state) {
      const now = clock.now().getTime();
      for (const [k, s] of map) if (isOver(s, now)) map.delete(k);
      map.set(key, state);
    },
    clear: (key) => void map.delete(key),
  };
}
