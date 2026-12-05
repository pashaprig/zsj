import type { MinuteWindow } from '../application/ports';

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;

/** Process-wide sliding window per address; lost on restart (ADR-0005). */
export function createMinuteWindow(): MinuteWindow {
  const seen = new Map<string, number[]>();
  return {
    allow(addressKey, nowMs) {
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
