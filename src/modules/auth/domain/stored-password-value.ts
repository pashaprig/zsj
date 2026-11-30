/**
 * The stored Admin password value (contracts/cli.md §Output): `scrypt:<N>:<r>:<p>:<salt>:<hash>`,
 * salt and hash in base64url without padding. Only `[A-Za-z0-9_:-]` — no `$` for the env loader to
 * expand, no quotes needed. The one parser/serializer shared by the config reader and the command.
 */
export type StoredPasswordValue = {
  N: number;
  r: number;
  p: number;
  salt: Uint8Array;
  hash: Uint8Array;
};

const PREFIX = 'scrypt';
const DECIMAL = /^[1-9][0-9]*$/;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

export function formatStoredPasswordValue(v: StoredPasswordValue): string {
  return [PREFIX, v.N, v.r, v.p, toBase64Url(v.salt), toBase64Url(v.hash)].join(':');
}

/** The value, or null for anything that is not exactly the format (spec AC-03: unreadable). */
export function parseStoredPasswordValue(text: string): StoredPasswordValue | null {
  const parts = text.split(':');
  if (parts.length !== 6) return null;
  const [prefix, n, r, p, salt, hash] = parts as [string, string, string, string, string, string];
  if (prefix !== PREFIX) return null;
  if (![n, r, p].every((x) => DECIMAL.test(x))) return null;
  const bytes = [salt, hash].map(fromBase64Url);
  if (!bytes[0] || !bytes[1]) return null;
  const nums = [n, r, p].map(Number);
  if (!nums.every(Number.isSafeInteger)) return null;
  const v = { N: nums[0]!, r: nums[1]!, p: nums[2]!, salt: bytes[0], hash: bytes[1] };
  return isUsable(v) ? v : null;
}

/**
 * Only values scrypt can verify safely on the shared server count as readable (review 2026-11-28 F4):
 * N a power of 2 in [2^14, 2^20], r in [1, 32], p in [1, 16], salt ≥ 16 bytes, hash exactly 32 bytes.
 * Anything else — a truncated hash that almost any password matches, an N scrypt rejects, a cost that
 * allocates gigabytes — makes sign-in unavailable instead.
 */
function isUsable(v: StoredPasswordValue): boolean {
  const powerOf2 = (x: number) => (x & (x - 1)) === 0;
  return (
    v.N >= 2 ** 14 &&
    v.N <= 2 ** 20 &&
    powerOf2(v.N) &&
    v.r >= 1 &&
    v.r <= 32 &&
    v.p >= 1 &&
    v.p <= 16 &&
    v.salt.length >= 16 &&
    v.hash.length === 32
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array | null {
  // A base64 length of 1 mod 4 is never valid; padding and the standard alphabet are refused.
  if (!BASE64URL.test(text) || text.length % 4 === 1) return null;
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return toBase64Url(bytes) === text ? bytes : null;
}
