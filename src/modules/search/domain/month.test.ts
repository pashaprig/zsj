import { describe, expect, it } from 'vitest';
import { kyivMonth } from './month';

describe('kyivMonth (ADR-0005)', () => {
  it('is already December in Kyiv at 2026-11-30T23:30Z', () => {
    expect(kyivMonth(new Date('2026-11-30T23:30:00Z'))).toBe('2026-12-01');
  });
  it('is still November in Kyiv at 2026-11-30T21:30Z', () => {
    expect(kyivMonth(new Date('2026-11-30T21:30:00Z'))).toBe('2026-11-01');
  });
  it('uses summer time (UTC+3): 2026-06-30T21:30Z is July', () => {
    expect(kyivMonth(new Date('2026-06-30T21:30:00Z'))).toBe('2026-07-01');
  });
  it('rolls the year: 2026-12-31T22:30Z is January 2027', () => {
    expect(kyivMonth(new Date('2026-12-31T22:30:00Z'))).toBe('2027-01-01');
  });
  it('mid-month gives the first day', () => {
    expect(kyivMonth(new Date('2026-03-15T12:00:00Z'))).toBe('2026-03-01');
  });
});
