import { describe, expect, it } from 'vitest';
import { canDelete, deletesIssue } from './delete-rule';

describe('delete rule (AC-09, AC-10)', () => {
  it('allows deleting only a variant with no published articles', () => {
    expect(canDelete({ publishedAt: null })).toBe(true);
    expect(canDelete({ publishedAt: new Date('2026-11-01T00:00:00Z') })).toBe(false);
  });

  it('takes the Issue with its last variant', () => {
    expect(deletesIssue(0)).toBe(true);
    expect(deletesIssue(1)).toBe(false);
  });
});
