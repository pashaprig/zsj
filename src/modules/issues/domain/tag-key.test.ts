import { describe, expect, it } from 'vitest';
import { tagKey } from './tag-key';

describe('tagKey (AC-13b)', () => {
  it('maps «Бронхит», «БРОНХИТ» and « бронхит » to one key', () => {
    expect(tagKey('Бронхит')).toBe('бронхит');
    expect(tagKey('БРОНХИТ')).toBe('бронхит');
    expect(tagKey(' бронхит ')).toBe('бронхит');
  });

  it('collapses inner whitespace', () => {
    expect(tagKey('Хронічний   \t бронхіт')).toBe('хронічний бронхіт');
  });
});
