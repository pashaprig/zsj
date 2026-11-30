import { describe, expect, it } from 'vitest';
import { variantState } from './variant-state';

const v = { id: 'v1', coverVersion: 'c1' };

describe('variantState (AC-05, AC-07)', () => {
  it('shows a missing language neutrally as none', () => {
    expect(variantState(undefined, 0)).toEqual({ state: 'none' });
  });

  it('shows an unpublished variant as no articles yet', () => {
    expect(variantState({ ...v, publishedAt: null }, 0)).toEqual({
      state: 'no_articles',
      variantId: 'v1',
      coverVersion: 'c1',
    });
  });

  it('shows a published variant with its article count', () => {
    expect(variantState({ ...v, publishedAt: new Date() }, 14)).toEqual({
      state: 'published',
      variantId: 'v1',
      coverVersion: 'c1',
      articleCount: 14,
    });
  });
});
