// Public API of the `auth` module. Everything outside the module imports only from here (ADR-0004).
import type { SessionCheck } from './application/check-session';
import {
  produceStoredPasswordValue as produce,
  type ProduceResult,
} from './application/produce-stored-password-value';
import type { SignInInput, SignInResult } from './application/sign-in';
import { getAuth } from './infra/compose';
import { createScryptHasher } from './infra/scrypt-hasher';

export { addressKey } from './domain/address-key';
export { ADMIN_START_PATH, safeReturnTarget } from './domain/return-target';
export { SESSION_COOKIE_GRACE_MS, SESSION_COOKIE_NAME, SESSION_TTL_MS } from './domain/session';
export { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './domain/password';
export type { ProduceResult, SessionCheck, SignInInput, SignInResult };

/** Sign in with the Admin password (sad.md §6 flow 1). */
export const signIn = (input: SignInInput): Promise<SignInResult> => getAuth().signIn(input);

/** Is this cookie value a live Admin session? Cache-only, synchronous (flow 3). */
export const checkSession = (cookieValue: string | undefined): SessionCheck =>
  getAuth().checkSession(cookieValue);

/** «Вийти»: end this session in every browser (flow 4). */
export const signOut = (cookieValue: string | undefined): Promise<void> => getAuth().signOut(cookieValue);

/** Whether sign-in is possible with the current server configuration (AC-03). */
export const getAuthStatus = (): 'available' | 'unavailable' => getAuth().status();

/** Read the configuration and warm the session cache at startup (flow 5). Never throws for a bad config. */
export const warmAuth = (): Promise<void> => getAuth().warm();

/** The stored password value for ADMIN_PASSWORD_HASH (the admin:password command, AC-12). */
export const produceStoredPasswordValue = (password: string): Promise<ProduceResult> =>
  produce(password, createScryptHasher());
