import { describe, expect, it } from 'vitest';
import { checkQuestion } from './question';

describe('checkQuestion (AC-02)', () => {
  it.each(['', '   ', '?!?!', ' . , ; '])('rejects %j', (raw) => {
    expect(checkQuestion(raw)).toEqual({ valid: false });
  });

  it('accepts a normal question and returns it', () => {
    expect(checkQuestion('як знизити тиск без ліків')).toEqual({ valid: true, text: 'як знизити тиск без ліків' });
  });

  it('trims surrounding spaces and uses the trimmed text', () => {
    expect(checkQuestion('  тиск ')).toEqual({ valid: true, text: 'тиск' });
  });

  it('accepts digits as text', () => {
    expect(checkQuestion('?? 120 ??')).toMatchObject({ valid: true });
  });

  it('accepts exactly 200 characters and rejects 201 (not cut)', () => {
    expect(checkQuestion('а'.repeat(200))).toEqual({ valid: true, text: 'а'.repeat(200) });
    expect(checkQuestion('а'.repeat(201))).toEqual({ valid: false });
  });

  it('counts Unicode code points, not UTF-16 units', () => {
    expect(checkQuestion('\u{1D400}'.repeat(200))).toMatchObject({ valid: true });
    expect(checkQuestion('\u{1D400}'.repeat(201))).toEqual({ valid: false });
  });

  it('measures length after trimming', () => {
    expect(checkQuestion(` ${'а'.repeat(200)} `)).toMatchObject({ valid: true });
  });
});
