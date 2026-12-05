import { describe, expect, it } from 'vitest';
import { cutPassages } from './passages';

const p = (text: string) => ({ kind: 'paragraph' as const, text });
const h = (text: string) => ({ kind: 'subheading' as const, text });
const sentences = (n: number, tag = 'S') =>
  Array.from({ length: n }, (_, i) => `Речення ${tag}${i + 1} про здоров'я.`).join(' ');
const count = (s: string) => (s.match(/Речення/g) ?? []).length;

describe('cutPassages (ADR-0004)', () => {
  it('returns nothing for an empty body', () => {
    expect(cutPassages('Заголовок', [])).toEqual([]);
  });

  it('keeps a 2-3 sentence paragraph as one passage', () => {
    const out = cutPassages('Заголовок', [p(sentences(3))]);
    expect(out).toHaveLength(1);
    expect(out[0]!.content).toBe(sentences(3));
  });

  it('embedText holds the article title and the passage', () => {
    const [first] = cutPassages('Тиск і серце', [p(sentences(2))]);
    expect(first!.embedText).toContain('Тиск і серце');
    expect(first!.embedText).toContain(first!.content);
    expect(first!.embedText.indexOf('Тиск і серце')).toBeLessThan(first!.embedText.indexOf(first!.content));
  });

  it('joins a one-sentence paragraph with the next', () => {
    const out = cutPassages('Т', [p(sentences(1, 'A')), p(sentences(2, 'B'))]);
    expect(out).toHaveLength(1);
    expect(out[0]!.content).toContain('A1');
    expect(out[0]!.content).toContain('B2');
  });

  it('cuts a long paragraph at sentence ends into passages of 2-3 sentences, losing nothing', () => {
    const out = cutPassages('Т', [p(sentences(7))]);
    expect(out.length).toBeGreaterThan(1);
    for (const o of out) {
      expect(count(o.content)).toBeGreaterThanOrEqual(2);
      expect(count(o.content)).toBeLessThanOrEqual(3);
      expect(o.content.trim()).toMatch(/\.$/);
    }
    expect(out.reduce((n, o) => n + count(o.content), 0)).toBe(7);
  });

  it('a sub-heading travels with the following paragraph', () => {
    const out = cutPassages('Т', [p(sentences(2, 'A')), h('Підзаголовок'), p(sentences(2, 'B'))]);
    expect(out).toHaveLength(2);
    expect(out[0]!.content).not.toContain('Підзаголовок');
    expect(out[1]!.content).toContain('Підзаголовок');
    expect(out[1]!.content).toContain('B1');
  });

  it('joins a short last paragraph with the previous passage', () => {
    const out = cutPassages('Т', [p(sentences(2, 'A')), p(sentences(1, 'B'))]);
    expect(out).toHaveLength(1);
    expect(out[0]!.content).toContain('A1');
    expect(out[0]!.content).toContain('B1');
  });

  it('a lone one-sentence article gives one passage', () => {
    expect(cutPassages('Т', [p(sentences(1))])).toHaveLength(1);
  });
});
