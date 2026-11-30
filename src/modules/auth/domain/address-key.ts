/**
 * The address a sign-in attempt is counted under (spec AC-07 «one address», sad.md §8): one IPv4
 * address, or one IPv6 /64 block; IPv4-mapped IPv6 counts as the IPv4. Anything missing or
 * unparsable shares one «unknown» bucket.
 */
export const UNKNOWN_ADDRESS_KEY = 'unknown';

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const HEXTET = /^[0-9a-f]{1,4}$/;

export function addressKey(raw: string | undefined): string {
  const text = raw?.trim().toLowerCase() ?? '';
  if (IPV4.test(text)) return text;
  if (text.startsWith('::ffff:') && IPV4.test(text.slice(7))) return text.slice(7);
  const hextets = expandIpv6(text);
  if (!hextets) return UNKNOWN_ADDRESS_KEY;
  return `${hextets.slice(0, 4).join(':')}::/64`;
}

/** The 8 hextets of an IPv6 address (no leading zeros), or null. */
function expandIpv6(text: string): string[] | null {
  if (!text.includes(':')) return null;
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const all = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail];
  if (!all.every((h) => HEXTET.test(h))) return null;
  return all.map((h) => parseInt(h, 16).toString(16));
}
