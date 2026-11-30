import { describe, expect, it } from 'vitest';
import { heldNumbers, parseIssueDraft } from './issue-draft';

const TODAY = new Date('2026-11-28T12:00:00Z');
const ok = { year: '2026', number: '11', languages: ['uk'] };

describe('parseIssueDraft (AC-02)', () => {
  it('accepts a single issue with one language', () => {
    expect(parseIssueDraft(ok, TODAY)).toEqual({
      ok: true,
      draft: { year: 2026, numberLow: 11, numberHigh: 11, languages: ['uk'] },
    });
  });

  it.each([
    ['7-8', 7, 8],
    ['7–8', 7, 8],
    [' 11 ', 11, 11],
    ['7 – 8', 7, 8],
    ['23-24', 23, 24],
    ['1', 1, 1],
    ['24', 24, 24],
  ])('accepts the number «%s» as %i..%i', (number, low, high) => {
    const r = parseIssueDraft({ ...ok, number }, TODAY);
    expect(r).toMatchObject({ ok: true, draft: { numberLow: low, numberHigh: high } });
  });

  it.each(['8-7', '7-9', '24-25', '0', '25', 'abc', '7-', '-8', '7-8-9', '1.5', '07x'])(
    'rejects the number «%s» with number_format',
    (number) => {
      expect(parseIssueDraft({ ...ok, number }, TODAY)).toEqual({
        ok: false,
        fields: [{ field: 'number', rule: 'number_format' }],
      });
    },
  );

  it.each([
    ['2027', true],
    ['2002', true],
    ['2001', false],
    ['2028', false],
    ['20x6', false],
  ])('year «%s» accepted: %s', (year, accepted) => {
    const r = parseIssueDraft({ ...ok, year }, TODAY);
    if (accepted) expect(r.ok).toBe(true);
    else expect(r).toEqual({ ok: false, fields: [{ field: 'year', rule: 'year_range' }] });
  });

  it('reports a missing year and number as required', () => {
    expect(parseIssueDraft({ year: ' ', number: '', languages: ['ru'] }, TODAY)).toEqual({
      ok: false,
      fields: [
        { field: 'year', rule: 'year_required' },
        { field: 'number', rule: 'number_required' },
      ],
    });
  });

  it('returns every wrong field together', () => {
    expect(parseIssueDraft({ year: '2001', number: '25', languages: [] }, TODAY)).toEqual({
      ok: false,
      fields: [
        { field: 'year', rule: 'year_range' },
        { field: 'number', rule: 'number_format' },
        { field: 'languages', rule: 'language_required' },
      ],
    });
  });

  it('keeps known languages once, in uk-ru order, and ignores unknown ones', () => {
    expect(parseIssueDraft({ ...ok, languages: ['ru', 'uk', 'ru'] }, TODAY)).toMatchObject({
      ok: true,
      draft: { languages: ['uk', 'ru'] },
    });
    expect(parseIssueDraft({ ...ok, languages: ['en'] }, TODAY)).toEqual({
      ok: false,
      fields: [{ field: 'languages', rule: 'language_required' }],
    });
  });
});

describe('heldNumbers', () => {
  it('lists the one or two numbers an Issue holds', () => {
    expect(heldNumbers({ year: 2026, numberLow: 11, numberHigh: 11, languages: ['uk'] })).toEqual([11]);
    expect(heldNumbers({ year: 2026, numberLow: 7, numberHigh: 8, languages: ['uk'] })).toEqual([7, 8]);
  });
});
