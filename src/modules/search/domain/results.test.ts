import { describe, expect, it } from 'vitest';
import { shapeHits, wantsFallback } from './results';

const row = (articleId: string, similarity: number, content = `${articleId}-${similarity}`) => ({
  articleId,
  content,
  similarity,
});

describe('shapeHits (AC-01, AC-04)', () => {
  it('returns nothing for no rows', () => {
    expect(shapeHits([], 0.5)).toEqual([]);
  });

  it('keeps only the best passage of an article, as its excerpt', () => {
    const hits = shapeHits([row('a', 0.6, 'weak'), row('a', 0.9, 'best'), row('a', 0.7, 'mid')], 0.5);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ articleId: 'a', excerpt: 'best' });
  });

  it('drops articles below the bar and keeps one exactly at it', () => {
    const hits = shapeHits([row('a', 0.5), row('b', 0.4999), row('c', 0.8)], 0.5);
    expect(hits.map((h) => h.articleId)).toEqual(['c', 'a']);
  });

  it('returns closest first', () => {
    const hits = shapeHits([row('a', 0.6), row('b', 0.9), row('c', 0.7)], 0.5);
    expect(hits.map((h) => h.articleId)).toEqual(['b', 'c', 'a']);
  });

  it('caps at the 10 closest of 25 articles', () => {
    const rows = Array.from({ length: 25 }, (_, i) => row(`a${i}`, 0.5 + i / 100));
    const hits = shapeHits(rows, 0.5);
    expect(hits).toHaveLength(10);
    expect(hits[0]!.articleId).toBe('a24');
    expect(hits[9]!.articleId).toBe('a15');
  });

  it('shows no loosely related articles when all are under the bar', () => {
    expect(shapeHits([row('a', 0.2), row('b', 0.3)], 0.5)).toEqual([]);
  });
});

describe('wantsFallback (AC-05)', () => {
  const one = [{ articleId: 'a', excerpt: 'x' }];
  it('is true only for uk with no hit', () => {
    expect(wantsFallback('uk', [])).toBe(true);
  });
  it('is false for uk with hits', () => {
    expect(wantsFallback('uk', one)).toBe(false);
  });
  it('is false for ru, with or without hits', () => {
    expect(wantsFallback('ru', [])).toBe(false);
    expect(wantsFallback('ru', one)).toBe(false);
  });
});
