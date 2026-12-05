import type { MinuteWindow } from '../application/ports';

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;

/**
 * Process-wide sliding window per address; lost on restart (ADR-0005). At most once a minute a write also drops every
 * address whose last search is older than the window, so the map holds only the last minute's addresses.
 */
export function createMinuteWindow(seen: Map<string, number[]> = new Map()): MinuteWindow {
  let lastSweepMs = -Infinity;
  const sweep = (nowMs: number) => {
    if (nowMs - lastSweepMs < WINDOW_MS) return;
    lastSweepMs = nowMs;
    for (const [key, times] of seen) if (times.at(-1)! <= nowMs - WINDOW_MS) seen.delete(key);
  };
  return {
    allow(addressKey, nowMs) {
      sweep(nowMs);
      const recent = (seen.get(addressKey) ?? []).filter((t) => t > nowMs - WINDOW_MS);
      if (recent.length >= MAX_PER_WINDOW) {
        seen.set(addressKey, recent);
        return false;
      }
      recent.push(nowMs);
      seen.set(addressKey, recent);
      return true;
    },
  };
}
