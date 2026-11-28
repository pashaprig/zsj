import { describe, expect, it } from 'vitest';
import { switchTarget } from './language-switch-target';

const NOW = new Date('2026-11-28T12:00:00Z');
const hint = (year: number) => ({ pathname: '/archive', query: { year: String(year) } });

describe('switchTarget (ADR-0003, AC-09)', () => {
  it.each([
    ['/archive/2026-11', hint(2026)],
    ['/archive/2026-07-08', hint(2026)],
    ['/archive/2026-07-08/some-slug', hint(2026)],
    ['/archive/2025', hint(2025)],
    ['/archive/2002', hint(2002)],
  ])('maps %s to the other archive with a year hint', (pathname, expected) => {
    expect(switchTarget(pathname, NOW)).toEqual(expected);
  });

  it.each(['/archive', '/archive/', '/archive/abc', '/archive/2026-7', '/archive/1990', '/archive/2026-07-09', '/archive/2026/extra', '/archive/2026-11/slug/extra'])(
    'maps %s to the archive root without a hint',
    (pathname) => {
      expect(switchTarget(pathname, NOW)).toBe('/archive');
    },
  );

  it.each(['/', '/subscription', '/advertising', '/archived', '/search'])('keeps a non-archive path %s', (pathname) => {
    expect(switchTarget(pathname, NOW)).toBe(pathname);
  });

  it('never carries the current issue key', () => {
    for (const p of ['/archive/2026-11', '/archive/2026-07-08', '/archive/2026-07-08/slug']) {
      const target = JSON.stringify(switchTarget(p, NOW));
      expect(target).not.toMatch(/2026-\d{2}/);
    }
  });
});
