import { describe, expect, it } from 'vitest';
import { routing } from './routing';

describe('locale routing', () => {
  it('sends no other-language Link header: only archive year pages name a counterpart (AC-08, AC-11)', () => {
    expect(routing.alternateLinks).toBe(false);
  });
});
