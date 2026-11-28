/** The Admin password policy (spec AC-12, §6): 12–128 characters as typed, after Unicode NFC. */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordPolicyResult =
  | { ok: true; normalized: string }
  | { ok: false; reason: 'too_short' | 'too_long'; limit: number };

/**
 * Normalize to NFC and count code points — a Cyrillic letter counts like a Latin one, an astral
 * character counts once. Nothing is trimmed: every typed character is part of the password.
 */
export function checkPasswordPolicy(raw: string): PasswordPolicyResult {
  const normalized = raw.normalize('NFC');
  const length = [...normalized].length;
  if (length < PASSWORD_MIN_LENGTH) return { ok: false, reason: 'too_short', limit: PASSWORD_MIN_LENGTH };
  if (length > PASSWORD_MAX_LENGTH) return { ok: false, reason: 'too_long', limit: PASSWORD_MAX_LENGTH };
  return { ok: true, normalized };
}
