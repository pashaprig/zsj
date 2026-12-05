import { describe, expect, it } from 'vitest';
import { addressKey } from '@/modules/auth';

// T12: search keys its per-address minute window with the same address rule as admin sign-in (AC-03b).
describe('auth public API: addressKey', () => {
  it('is exported and groups IPv6 by /64, IPv4 as is', () => {
    expect(addressKey('203.0.113.5')).toBe('203.0.113.5');
    expect(addressKey('2001:db8:1:2:aaaa::1')).toBe(addressKey('2001:db8:1:2:bbbb::9'));
    expect(addressKey(undefined)).toBe('unknown');
  });
});
