/* eslint-disable no-restricted-imports -- test fixture (data-model.md §Test fixtures) builds module internals */
import { produceStoredPasswordValue } from '@/modules/auth/application/produce-stored-password-value';
import type { AuthConfigStatus, AuthLog } from '@/modules/auth/application/ports';
import { readAuthConfig } from '@/modules/auth/infra/auth-config';
import { createScryptHasher } from '@/modules/auth/infra/scrypt-hasher';

/** The lowest scrypt cost a stored value may carry (stored-password-value.ts), the cheapest the tests can use. */
export const TEST_SCRYPT_COST = { N: 16384, r: 8, p: 1 };

export const silentLog: AuthLog = { event: () => {} };

/**
 * An auth configuration built the production way: the stored value comes from the real
 * produceStoredPasswordValue, the status from the real readAuthConfig. Pass `secret` of 31
 * characters or `storedPasswordValue: undefined` for the AC-03 variants.
 */
export async function testAuthConfig(
  opts: { password?: string; secret?: string; storedPasswordValue?: string | null } = {},
): Promise<{ config: AuthConfigStatus; env: { ADMIN_PASSWORD_HASH?: string; SESSION_SECRET?: string } }> {
  const password = opts.password ?? 'correct horse battery';
  const secret = opts.secret ?? 'x'.repeat(32);
  let stored: string | undefined;
  if (opts.storedPasswordValue === undefined) {
    const produced = await produceStoredPasswordValue(
      password,
      createScryptHasher({ cost: TEST_SCRYPT_COST }),
    );
    if (!produced.ok) throw new Error(`test password refused: ${produced.reason}`);
    stored = produced.value;
  } else {
    stored = opts.storedPasswordValue ?? undefined;
  }
  const env = { ADMIN_PASSWORD_HASH: stored, SESSION_SECRET: secret };
  return { config: readAuthConfig(env, silentLog), env };
}
