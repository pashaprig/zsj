import { describe, expect, it } from 'vitest';
import { fakeClock } from '../application/fakes.test-helpers';
import { createMemoryAttemptStore } from './memory-attempt-store';

const MIN = 60_000;

describe('createMemoryAttemptStore (AC-07)', () => {
  it('keeps state per key and clears it', () => {
    const clock = fakeClock();
    const store = createMemoryAttemptStore(clock, new Map());
    const t = clock.now().getTime();
    store.set('a', { wrongAt: [t] });
    expect(store.get('a')).toEqual({ wrongAt: [t] });
    expect(store.get('b')).toBeUndefined();
    store.clear('a');
    expect(store.get('a')).toBeUndefined();
  });

  it('drops entries whose window and pause are both over', () => {
    const clock = fakeClock();
    const map = new Map();
    const store = createMemoryAttemptStore(clock, map);
    const t = clock.now().getTime();
    store.set('old', { wrongAt: [t] });
    store.set('paused', { wrongAt: [], pausedUntil: t + 20 * MIN });
    clock.advance(16 * MIN);
    store.set('new', { wrongAt: [clock.now().getTime()] });
    expect(store.get('old')).toBeUndefined();
    expect(store.get('paused')).toBeDefined();
    expect(map.size).toBe(2);
  });

  it('shares one map per process by default', () => {
    const clock = fakeClock();
    createMemoryAttemptStore(clock).set('shared-key', { wrongAt: [clock.now().getTime()] });
    expect(createMemoryAttemptStore(clock).get('shared-key')).toBeDefined();
    createMemoryAttemptStore(clock).clear('shared-key');
  });
});
