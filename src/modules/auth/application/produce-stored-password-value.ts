import { checkPasswordPolicy } from '../domain/password';
import { formatStoredPasswordValue } from '../domain/stored-password-value';
import type { PasswordHasher } from './ports';

export type ProduceResult = { ok: true; value: string } | { ok: false; reason: 'too_short' | 'too_long'; limit: number };

/** The stored password value for the server configuration (contracts/cli.md, AC-12). */
export async function produceStoredPasswordValue(password: string, hasher: PasswordHasher): Promise<ProduceResult> {
  const policy = checkPasswordPolicy(password);
  if (!policy.ok) return policy;
  return { ok: true, value: formatStoredPasswordValue(await hasher.hash(policy.normalized)) };
}
