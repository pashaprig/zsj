import { describe, expect, it } from 'vitest';
import { UNKNOWN_ADDRESS_KEY, addressKey } from './address-key';

describe('addressKey (AC-07 «one address»)', () => {
  it('keys an IPv4 address by itself', () => {
    expect(addressKey('203.0.113.5')).toBe('203.0.113.5');
    expect(addressKey('203.0.113.6')).not.toBe(addressKey('203.0.113.5'));
  });

  it('keys an IPv4-mapped IPv6 address as the IPv4', () => {
    expect(addressKey('::ffff:203.0.113.5')).toBe('203.0.113.5');
    expect(addressKey('::FFFF:203.0.113.5')).toBe('203.0.113.5');
  });

  it('keys all IPv6 addresses of one /64 together', () => {
    expect(addressKey('2001:db8:0:0::1')).toBe(addressKey('2001:db8::ffff'));
    expect(addressKey('2001:DB8:0000:0000:1:2:3:4')).toBe(addressKey('2001:db8::1'));
  });

  it('keys a different /64 differently', () => {
    expect(addressKey('2001:db8:0:1::1')).not.toBe(addressKey('2001:db8::1'));
  });

  it('never keys an IPv6 block like an IPv4 address or the unknown key', () => {
    expect(addressKey('2001:db8::1')).not.toBe(UNKNOWN_ADDRESS_KEY);
    expect(addressKey('2001:db8::1')).toContain(':');
  });

  it.each([undefined, '', 'garbage', '999.1.1.1', '1.2.3', '1.2.3.4.5', '2001:db8::1::2', '2001:db8:g::1', '1:2:3:4:5:6:7:8:9'])(
    'falls back to the shared unknown key for %s',
    (raw) => {
      expect(addressKey(raw)).toBe(UNKNOWN_ADDRESS_KEY);
    },
  );

  it('ignores surrounding whitespace in the header value', () => {
    expect(addressKey(' 203.0.113.5 ')).toBe('203.0.113.5');
  });
});
