/**
 * Sign-in pause rules (spec AC-07) as pure functions of time. Only wrong attempts of the last
 * 15 minutes count; the 5th starts a 15-minute pause from that moment and resets the count;
 * attempts refused during a pause are never recorded, so they neither count nor extend it.
 */
export const ATTEMPT_WINDOW_MS = 15 * 60_000;
export const MAX_WRONG_ATTEMPTS = 5;
export const PAUSE_MS = 15 * 60_000;

export type AttemptState = { readonly wrongAt: readonly number[]; readonly pausedUntil?: number };

export type PauseStatus = { paused: true; minutesLeft: number } | { paused: false };

export function pauseStatus(state: AttemptState, now: number): PauseStatus {
  if (state.pausedUntil === undefined || now >= state.pausedUntil) return { paused: false };
  return { paused: true, minutesLeft: Math.ceil((state.pausedUntil - now) / 60_000) };
}

/** Record one wrong attempt at `now`; call it only when the address is not paused. */
export function recordWrongAttempt(
  state: AttemptState,
  now: number,
): { state: AttemptState; pauseStartedUntil?: number } {
  const wrongAt = [...state.wrongAt.filter((t) => now - t < ATTEMPT_WINDOW_MS), now];
  if (wrongAt.length >= MAX_WRONG_ATTEMPTS) {
    const pausedUntil = now + PAUSE_MS;
    return { state: { wrongAt: [], pausedUntil }, pauseStartedUntil: pausedUntil };
  }
  return { state: { wrongAt } };
}
