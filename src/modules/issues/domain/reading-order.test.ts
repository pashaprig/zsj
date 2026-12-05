import { describe, expect, it } from 'vitest';
import { moreFromIssue, rankSimilar } from './reading-order';

describe('moreFromIssue (AC-08, AC-09)', () => {
  it('lists the articles after the current one in paper order', () => {
    expect(moreFromIssue([1, 2, 3, 4], 2)).toEqual([3, 4, 1]);
  });

  it('continues from the variant start after the last article', () => {
    expect(moreFromIssue([1, 2, 3, 4], 4)).toEqual([1, 2, 3]);
  });

  it('never lists the article itself and lists every other one', () => {
    const result = moreFromIssue([1, 2, 3, 4, 5], 3);
    expect(result).not.toContain(3);
    expect([...result].sort()).toEqual([1, 2, 4, 5]);
  });

  it('is empty for a variant with one article', () => {
    expect(moreFromIssue([1], 1)).toEqual([]);
  });
});

describe('rankSimilar (AC-08)', () => {
  const c = (sharedTags: number, year: number, numberHigh: number) => ({ sharedTags, year, numberHigh });

  it('orders by most shared tags first', () => {
    expect(rankSimilar([c(1, 2026, 11), c(3, 2020, 1), c(2, 2025, 5)]).map((x) => x.sharedTags)).toEqual([3, 2, 1]);
  });

  it('among equals puts the newer issue first: year, then higher number', () => {
    const ranked = rankSimilar([c(2, 2025, 12), c(2, 2026, 3), c(2, 2026, 11)]);
    expect(ranked).toEqual([c(2, 2026, 11), c(2, 2026, 3), c(2, 2025, 12)]);
  });

  it('keeps 5 by default and honours an explicit limit', () => {
    const many = Array.from({ length: 8 }, (_, i) => c(i + 1, 2026, 1));
    expect(rankSimilar(many)).toHaveLength(5);
    expect(rankSimilar(many, 2)).toHaveLength(2);
    expect(rankSimilar([])).toEqual([]);
  });

  it('does not mutate its input', () => {
    const input = [c(1, 2026, 1), c(2, 2026, 1)];
    rankSimilar(input);
    expect(input[0]!.sharedTags).toBe(1);
  });
});
