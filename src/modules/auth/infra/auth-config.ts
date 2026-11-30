import { createHmac, randomBytes } from 'node:crypto';
import type { AuthConfigStatus, AuthLog, Keyring } from '../application/ports';
import { parseStoredPasswordValue } from '../domain/stored-password-value';

export const SESSION_SECRET_MIN_LENGTH = 32;

type AuthEnv = { ADMIN_PASSWORD_HASH?: string; SESSION_SECRET?: string };

/**
 * Judge the auth configuration (sad.md §4 choice 5): «available» with a keyring, or «unavailable»
 * with one log line per bad value naming it — never its content. No default is ever substituted.
 */
export function readAuthConfig(env: AuthEnv, log: AuthLog): AuthConfigStatus {
  const problems: { value: keyof AuthEnv; reason: string }[] = [];
  const storedText = env.ADMIN_PASSWORD_HASH;
  const stored = storedText ? parseStoredPasswordValue(storedText) : null;
  if (!storedText) problems.push({ value: 'ADMIN_PASSWORD_HASH', reason: 'missing' });
  else if (!stored) problems.push({ value: 'ADMIN_PASSWORD_HASH', reason: 'unreadable' });
  const secret = env.SESSION_SECRET;
  if (!secret) problems.push({ value: 'SESSION_SECRET', reason: 'missing' });
  else if (secret.length < SESSION_SECRET_MIN_LENGTH) problems.push({ value: 'SESSION_SECRET', reason: 'too_short' });

  if (problems.length > 0 || !stored || !storedText || !secret) {
    for (const p of problems) log.event('auth.config.unavailable', p);
    return { status: 'unavailable' };
  }
  return { status: 'available', storedPasswordValue: stored, keyring: createKeyring(secret, storedText) };
}

function createKeyring(secret: string, storedText: string): Keyring {
  const hmac = (value: string) => createHmac('sha256', secret).update(value).digest('base64url');
  return {
    newToken: () => randomBytes(32).toString('base64url'),
    hmac,
    passwordFingerprint: hmac(storedText),
  };
}
