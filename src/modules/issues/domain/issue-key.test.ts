import { describe, expect, it } from 'vitest';
import {
  compareIssues,
  formatIssueKey,
  formatIssueLabel,
  parseArchiveSegment,
  parseIssueKey,
  parseYear,
  type IssueKey,
} from './issue-key';

const NOW = new Date('2026-11-28T12:00:00Z');

describe('parseIssueKey', () => {
  it('parses a single issue', () => {
    expect(parseIssueKey('2026-11')).toEqual({ year: 2026, low: 11, high: 11 });
    expect(parseIssueKey('2026-03')).toEqual({ year: 2026, low: 3, high: 3 });
  });

  it('parses a double issue of consecutive ascending numbers', () => {
    expect(parseIssueKey('2026-07-08')).toEqual({ year: 2026, low: 7, high: 8 });
  });

  it('parses one half of a double issue as a single issue, never equal to the double one (AC-06)', () => {
    expect(parseIssueKey('2026-07')).toEqual({ year: 2026, low: 7, high: 7 });
    expect(parseIssueKey('2026-07')).not.toEqual(parseIssueKey('2026-07-08'));
    expect(parseIssueKey('2026-08')).toEqual({ year: 2026, low: 8, high: 8 });
  });

  it.each(['2026-7', '26-11', '2026-011', '2026-07-8', '2026-07-09', '2026-08-07', '2026-07-07'])(
    'rejects malformed or non-consecutive key %s',
    (text) => {
      expect(parseIssueKey(text)).toBeNull();
    },
  );

  it.each(['2026-00', '2026-25', '2026-24-25', '2026-00-01'])('rejects numbers outside 1…24: %s', (text) => {
    expect(parseIssueKey(text)).toBeNull();
  });

  it.each(['', 'abcd', '<script>', '2026', '2026-11-', ' 2026-11', '2026-11 ', '2026_11', '٢٠٢٦-11'])(
    'rejects text that is not a key: %j',
    (text) => {
      expect(parseIssueKey(text)).toBeNull();
    },
  );

  it('accepts 2026-23-24 as the last possible double issue', () => {
    expect(parseIssueKey('2026-23-24')).toEqual({ year: 2026, low: 23, high: 24 });
  });
});

describe('parseYear', () => {
  it('accepts years of the paper: 2002 … next calendar year', () => {
    expect(parseYear('2002', NOW)).toBe(2002);
    expect(parseYear('2026', NOW)).toBe(2026);
    expect(parseYear('2027', NOW)).toBe(2027);
  });

  it.each(['2001', '2028', '1990', '3000', 'abcd', '<script>', '202', '20266', '', '2026-11'])(
    'rejects %j',
    (text) => {
      expect(parseYear(text, NOW)).toBeNull();
    },
  );

  it('uses the passed clock, not the real one', () => {
    expect(parseYear('2031', new Date('2030-06-01T00:00:00Z'))).toBe(2031);
    expect(parseYear('2027', new Date('2025-06-01T00:00:00Z'))).toBeNull();
  });
});

describe('parseArchiveSegment', () => {
  it('recognises a year', () => {
    expect(parseArchiveSegment('2026', NOW)).toEqual({ kind: 'year', year: 2026 });
  });

  it('recognises an issue key', () => {
    expect(parseArchiveSegment('2026-07-08', NOW)).toEqual({
      kind: 'issue',
      key: { year: 2026, low: 7, high: 8 },
    });
  });

  it.each(['1990', '3000', 'abcd', '2026-7', '2026-07-09', ''])('returns null for %j', (text) => {
    expect(parseArchiveSegment(text, NOW)).toBeNull();
  });
});

describe('formatIssueKey', () => {
  it('formats single and double keys with two-digit numbers', () => {
    expect(formatIssueKey({ year: 2026, low: 3, high: 3 })).toBe('2026-03');
    expect(formatIssueKey({ year: 2026, low: 11, high: 11 })).toBe('2026-11');
    expect(formatIssueKey({ year: 2026, low: 7, high: 8 })).toBe('2026-07-08');
  });

  it.each(['2026-03', '2026-11', '2026-07-08', '2002-01', '2026-23-24'])('round-trips %s', (text) => {
    const key = parseIssueKey(text);
    expect(key).not.toBeNull();
    expect(formatIssueKey(key as IssueKey)).toBe(text);
  });
});

describe('formatIssueLabel', () => {
  it('formats «№3, 2026» and «№7–8, 2026» with an en dash', () => {
    expect(formatIssueLabel({ year: 2026, low: 3, high: 3 })).toBe('№3, 2026');
    expect(formatIssueLabel({ year: 2026, low: 11, high: 11 })).toBe('№11, 2026');
    expect(formatIssueLabel({ year: 2026, low: 7, high: 8 })).toBe('№7–8, 2026');
  });
});

describe('compareIssues', () => {
  it('sorts newest first, a double issue by its higher number (AC-01)', () => {
    const issues: IssueKey[] = [
      { year: 2026, low: 7, high: 8 },
      { year: 2026, low: 10, high: 10 },
      { year: 2026, low: 9, high: 9 },
    ];
    expect([...issues].sort(compareIssues).map(formatIssueLabel)).toEqual([
      '№10, 2026',
      '№9, 2026',
      '№7–8, 2026',
    ]);
  });

  it('sorts a newer year before an older one', () => {
    const issues: IssueKey[] = [
      { year: 2025, low: 24, high: 24 },
      { year: 2026, low: 1, high: 1 },
    ];
    expect([...issues].sort(compareIssues).map(formatIssueKey)).toEqual(['2026-01', '2025-24']);
  });

  it('places №8 after the double issue №8–9 of the same year', () => {
    const issues: IssueKey[] = [
      { year: 2026, low: 7, high: 7 },
      { year: 2026, low: 8, high: 9 },
    ];
    expect([...issues].sort(compareIssues).map(formatIssueKey)).toEqual(['2026-08-09', '2026-07']);
  });
});
