/** What the sign-in action tells the form — never the typed password. */
export type SignInFormState =
  | { kind: 'idle' }
  | { kind: 'empty' }
  | { kind: 'wrong' }
  | { kind: 'pause_started' }
  | { kind: 'paused'; minutesLeft: number }
  | { kind: 'unavailable' };

export const INITIAL_SIGN_IN_STATE: SignInFormState = { kind: 'idle' };
