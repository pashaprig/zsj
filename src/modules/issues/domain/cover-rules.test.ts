import { describe, expect, it } from 'vitest';
import {
  COVER_MAX_BYTES,
  COVER_MAX_PIXELS,
  COVER_MAX_SIDE,
  COVER_MIN_SIDE,
  COVER_OUTPUT,
  checkCoverHeader,
} from './cover-rules';

const MB = 1024 * 1024;
const good = { format: 'jpeg', bytes: 2 * MB, width: 1200, height: 1700 };

describe('Cover limits (AC-03, ADR-0003, ADR-0004)', () => {
  it('has the input limits and output sizes of the ADRs', () => {
    expect(COVER_MAX_BYTES).toBe(10 * MB);
    expect(COVER_MIN_SIDE).toBe(600);
    expect(COVER_MAX_SIDE).toBe(6000);
    expect(COVER_MAX_PIXELS).toBe(36_000_000);
    expect(COVER_OUTPUT).toEqual({
      full: { maxSide: 1600, maxBytes: 300 * 1024 },
      thumb: { maxSide: 560, maxBytes: 60 * 1024 },
    });
  });
});

describe('checkCoverHeader (AC-03)', () => {
  it.each([
    ['jpeg', good],
    ['png', { ...good, format: 'png' }],
    ['webp', { ...good, format: 'webp' }],
    ['longer side exactly 600', { ...good, width: 600, height: 400 }],
    ['longer side exactly 6 000', { ...good, width: 3000, height: 6000 }],
    ['exactly 10 MB', { ...good, bytes: 10 * MB }],
    ['6 000 × 6 000 is exactly 36 MP', { ...good, width: 6000, height: 6000 }],
  ])('accepts %s', (_name, header) => {
    expect(checkCoverHeader(header)).toBeNull();
  });

  it.each([
    ['unreadable', 'unreadable' as const, 'unreadable'],
    ['svg', { ...good, format: 'svg' }, 'unsupported_type'],
    ['gif', { ...good, format: 'gif' }, 'unsupported_type'],
    ['pdf', { ...good, format: 'pdf' }, 'unsupported_type'],
    ['unknown format', { ...good, format: '' }, 'unsupported_type'],
    ['10 MB + 1 byte', { ...good, bytes: 10 * MB + 1 }, 'file_too_large'],
    ['longer side 599', { ...good, width: 599, height: 400 }, 'side_too_short'],
    ['6 001 × 100', { ...good, width: 6001, height: 100 }, 'side_too_long'],
    ['5 000 × 8 000 (40 MP)', { ...good, width: 5000, height: 8000 }, 'side_too_long'],
  ])('rejects %s', (_name, header, reason) => {
    expect(checkCoverHeader(header)).toBe(reason);
  });
});
