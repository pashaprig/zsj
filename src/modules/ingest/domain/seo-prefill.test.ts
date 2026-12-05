import { describe, expect, it } from 'vitest';
import type { Block } from '@/modules/issues';
import { prefillSeoDescription, prefillSeoTitle, SEO_DESCRIPTION_MAX, SEO_TITLE_MAX } from './seo-prefill';

// Synthetic text only. `words(n)` is n characters of 4-letter words and single spaces; n must be 4 mod 5.
function words(n: number): string {
  if (n % 5 !== 4) throw new Error('fixture: n must be 4 mod 5');
  return Array.from({ length: (n + 1) / 5 }, () => 'abcd').join(' ');
}
const para = (text: string): Block => ({ kind: 'paragraph', text });

describe('limits', () => {
  it('are 70 and 160 (AC-20)', () => {
    expect(SEO_TITLE_MAX).toBe(70);
    expect(SEO_DESCRIPTION_MAX).toBe(160);
  });
});

describe('prefillSeoTitle (AC-19)', () => {
  it('is the title, a dash and the paper short name: ЗОЖ for Russian', () => {
    expect(prefillSeoTitle('Бронхит: как помочь себе', 'ru')).toBe('Бронхит: как помочь себе — ЗОЖ');
  });

  it('uses ЗСЖ for Ukrainian', () => {
    expect(prefillSeoTitle('Як допомогти собі', 'uk')).toBe('Як допомогти собі — ЗСЖ');
  });

  it('keeps the paper name when the whole thing is exactly 70 characters', () => {
    const title = words(64); // 64 + " — ЗОЖ" (6) = 70
    const result = prefillSeoTitle(title, 'ru');
    expect(result).toBe(`${title} — ЗОЖ`);
    expect(result).toHaveLength(70);
  });

  it('drops the paper name first when the whole thing is over 70 but the title fits', () => {
    const title = words(69); // 69 + 6 = 75
    expect(prefillSeoTitle(title, 'ru')).toBe(title);
    const exactly70 = words(69) + 'x'; // 70 characters, last word is 5 long
    expect(prefillSeoTitle(exactly70, 'uk')).toBe(exactly70);
  });

  it('cuts a title longer than 70 at a whole word, without the paper name', () => {
    const title = words(74); // 15 words
    const result = prefillSeoTitle(title, 'ru');
    expect(result).toBe(words(69)); // 14 words = 69 characters; a 15th word would reach 74
    expect(result.length).toBeLessThanOrEqual(70);
  });

  it('never exceeds 70 nor is empty, and never cuts a word, on 300 synthetic titles', () => {
    for (let i = 0; i < 300; i++) {
      const count = 1 + (i % 40);
      const title = Array.from({ length: count }, (_, j) => 'w'.repeat(1 + ((i + j * 7) % 12))).join(' ');
      for (const language of ['ru', 'uk'] as const) {
        const result = prefillSeoTitle(title, language);
        expect(result.length).toBeGreaterThanOrEqual(1);
        expect(result.length).toBeLessThanOrEqual(70);
        const body = result.replace(/ — (ЗОЖ|ЗСЖ)$/, '');
        expect(title === body || title.startsWith(body + ' ')).toBe(true);
      }
    }
  });
});

describe('prefillSeoDescription (AC-19)', () => {
  it('takes the first whole sentences that fit within 160, across paragraph blocks', () => {
    const s1 = words(69) + '.'; // 70
    const s2 = words(69) + '.'; // 70, together 141
    const s3 = words(69) + '.'; // would reach 212
    const body: Block[] = [para(`${s1} ${s2}`), para(s3)];
    expect(prefillSeoDescription(body)).toBe(`${s1} ${s2}`);
  });

  it('skips subheading blocks', () => {
    const body: Block[] = [{ kind: 'subheading', text: 'A heading.' }, para('First sentence here. Second one!')];
    expect(prefillSeoDescription(body)).toBe('First sentence here. Second one!');
  });

  it('cuts a first sentence longer than 160 at a whole word, without an ellipsis', () => {
    const sentence = words(199) + '.'; // 200
    const result = prefillSeoDescription([para(sentence)]);
    expect(result).toBe(words(159)); // 32 words; a 33rd would reach 164
  });

  it('is an empty string for a body with no paragraph text', () => {
    expect(prefillSeoDescription([])).toBe('');
  });

  it('never exceeds 160 on 300 synthetic bodies', () => {
    for (let i = 0; i < 300; i++) {
      const sentences = Array.from({ length: 1 + (i % 6) }, (_, s) => {
        const count = 1 + ((i + s * 5) % 50);
        const text = Array.from({ length: count }, (_, j) => 'v'.repeat(1 + ((i + j * 3) % 10))).join(' ');
        return `${text}.`;
      });
      const result = prefillSeoDescription([para(sentences.join(' '))]);
      expect(result.length).toBeGreaterThanOrEqual(1);
      expect(result.length).toBeLessThanOrEqual(160);
    }
  });
});
