import { describe, expect, it } from 'vitest';
import { createMinuteWindow } from './minute-window';

/** The per-address window: 20 searches per address per minute, time injected (AC-03b). */
describe('minute window', () => {
  const T0 = Date.UTC(2031, 0, 1, 12, 0, 0);

  const fill = (w: ReturnType<typeof createMinuteWindow>, key: string, n: number, at: number) =>
    Array.from({ length: n }, () => w.allow(key, at));

  it('allows the 20th search in a minute and refuses the 21st', () => {
    const w = createMinuteWindow();
    expect(fill(w, 'addr-1', 20, T0).every(Boolean)).toBe(true);
    expect(w.allow('addr-1', T0 + 1_000)).toBe(false);
  });

  it('still allows another address', () => {
    const w = createMinuteWindow();
    fill(w, 'addr-1', 20, T0);
    expect(w.allow('addr-1', T0)).toBe(false);
    expect(w.allow('addr-2', T0)).toBe(true);
  });

  it('allows the address again 61 seconds after its searches', () => {
    const w = createMinuteWindow();
    fill(w, 'addr-1', 20, T0);
    expect(w.allow('addr-1', T0 + 59_999)).toBe(false);
    expect(w.allow('addr-1', T0 + 61_000)).toBe(true);
  });

  it('slides: searches older than a minute stop counting one by one', () => {
    const w = createMinuteWindow();
    fill(w, 'addr-1', 10, T0);
    fill(w, 'addr-1', 10, T0 + 30_000);
    expect(w.allow('addr-1', T0 + 40_000)).toBe(false);
    // the first ten expired, the later ten still count: ten more fit, the eleventh does not
    const later = fill(w, 'addr-1', 10, T0 + 61_000);
    expect(later.every(Boolean)).toBe(true);
    expect(w.allow('addr-1', T0 + 61_000)).toBe(false);
  });

  it('does not count refused searches against the address', () => {
    const w = createMinuteWindow();
    fill(w, 'addr-1', 20, T0);
    for (let i = 0; i < 50; i++) expect(w.allow('addr-1', T0 + 1_000)).toBe(false);
    expect(w.allow('addr-1', T0 + 61_000)).toBe(true);
  });

  it('forgets an address whose last search is over a minute old when another address searches (review F2)', () => {
    const seen = new Map<string, number[]>();
    const w = createMinuteWindow(seen);
    w.allow('addr-old', T0);
    w.allow('addr-recent', T0 + 30_000);
    w.allow('addr-new', T0 + 61_000);
    expect([...seen.keys()].sort()).toEqual(['addr-new', 'addr-recent']);
  });
});
