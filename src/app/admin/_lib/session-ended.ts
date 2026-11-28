/**
 * The one answer a refused Admin server action gives — the same for every action and reason
 * (AC-05). Kept free of server imports so client components (AdminForm) can compare against it.
 */
export const SESSION_ENDED = 'session_ended';
export type SessionEnded = typeof SESSION_ENDED;
