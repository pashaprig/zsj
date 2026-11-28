import { describe, expect, it } from 'vitest';
import {
  ATTEMPT_WINDOW_MS,
  MAX_WRONG_ATTEMPTS,
  PAUSE_MS,
  pauseStatus,
  recordWrongAttempt,
  type AttemptState,
} from './pause';

const MIN = 60_000;
const EMPTY: AttemptState = { wrongAt: [] };

function wrongTimes(times: number[], start: AttemptState = EMPTY) {
  let state = start;
  let started: number | undefined;
  for (const t of times) {
    const r = recordWrongAttempt(state, t);
    state = r.state;
    if (r.pauseStartedUntil !== undefined) started = r.pauseStartedUntil;
  }
  return { state, started };
}

describe('pause constants (AC-07)', () => {
  it('is 5 wrong attempts in a 15-minute window, then a 15-minute pause', () => {
    expect(MAX_WRONG_ATTEMPTS).toBe(5);
    expect(ATTEMPT_WINDOW_MS).toBe(15 * MIN);
    expect(PAUSE_MS).toBe(15 * MIN);
  });
});

describe('recordWrongAttempt + pauseStatus (AC-07)', () => {
  it('does not pause after 4 wrong attempts', () => {
    const { state, started } = wrongTimes([0, MIN, 2 * MIN, 3 * MIN]);
    expect(started).toBeUndefined();
    expect(pauseStatus(state, 3 * MIN)).toEqual({ paused: false });
  });

  it('pauses at the 5th wrong attempt for 15 minutes from that moment, reported once', () => {
    const t = 4 * MIN;
    const { state } = wrongTimes([0, MIN, 2 * MIN, 3 * MIN]);
    const r = recordWrongAttempt(state, t);
    expect(r.pauseStartedUntil).toBe(t + 15 * MIN);
    expect(r.state.pausedUntil).toBe(t + 15 * MIN);
    expect(r.state.wrongAt).toEqual([]);
    expect(pauseStatus(r.state, t)).toEqual({ paused: true, minutesLeft: 15 });
  });

  it('uses a rolling window: an attempt older than 15 minutes no longer counts', () => {
    const { state, started } = wrongTimes([0, MIN, 2 * MIN, 3 * MIN, 15 * MIN + 1]);
    expect(started).toBeUndefined();
    expect(state.wrongAt).toHaveLength(4);
    expect(pauseStatus(state, 15 * MIN + 1)).toEqual({ paused: false });
  });

  it('rounds the minutes left up (61 s → 2)', () => {
    const state: AttemptState = { wrongAt: [], pausedUntil: 100 * MIN };
    expect(pauseStatus(state, 100 * MIN - 61_000)).toEqual({ paused: true, minutesLeft: 2 });
    expect(pauseStatus(state, 100 * MIN - 1)).toEqual({ paused: true, minutesLeft: 1 });
  });

  it('ends the pause exactly at its end and leaves 5 fresh attempts', () => {
    const { state, started } = wrongTimes([0, 1, 2, 3, 4]);
    expect(started).toBe(4 + PAUSE_MS);
    const end = 4 + PAUSE_MS;
    expect(pauseStatus(state, end - 1)).toMatchObject({ paused: true });
    expect(pauseStatus(state, end)).toEqual({ paused: false });
    // 4 more wrong after the pause → still not paused (fresh count).
    const after = wrongTimes([end, end + 1, end + 2, end + 3], state);
    expect(after.started).toBeUndefined();
    expect(pauseStatus(after.state, end + 3)).toEqual({ paused: false });
    // the 5th fresh wrong attempt pauses again
    const fifth = recordWrongAttempt(after.state, end + 4);
    expect(fifth.pauseStartedUntil).toBe(end + 4 + PAUSE_MS);
  });

  it('does not mutate the given state', () => {
    const state: AttemptState = { wrongAt: [1, 2] };
    recordWrongAttempt(state, 3);
    expect(state).toEqual({ wrongAt: [1, 2] });
  });

  it('reports not paused for an empty state', () => {
    expect(pauseStatus(EMPTY, 0)).toEqual({ paused: false });
  });
});
