import { describe, expect, it } from 'vitest';
import { ValidationError } from '@/shared/errors';
import { bodyLength, parseBody } from './article-body';

describe('parseBody', () => {
  it('accepts an ordered array of paragraph and subheading blocks', () => {
    const blocks = [
      { kind: 'subheading', text: 'Причини' },
      { kind: 'paragraph', text: 'Текст.' },
    ];
    expect(parseBody(blocks)).toEqual(blocks);
  });

  it.each([
    ['not an array', 'text'],
    ['null', null],
    ['unknown kind', [{ kind: 'html', text: 'x' }]],
    ['empty text', [{ kind: 'paragraph', text: '' }]],
    ['missing text', [{ kind: 'paragraph' }]],
    ['non-string text', [{ kind: 'paragraph', text: 5 }]],
    ['non-object block', ['x']],
  ])('rejects %s with ValidationError', (_name, value) => {
    expect(() => parseBody(value)).toThrow(ValidationError);
  });
});

describe('bodyLength', () => {
  it('counts the characters of all block texts', () => {
    expect(
      bodyLength([
        { kind: 'subheading', text: 'abc' },
        { kind: 'paragraph', text: 'de' },
      ]),
    ).toBe(5);
    expect(bodyLength([])).toBe(0);
  });
});
