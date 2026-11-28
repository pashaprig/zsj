import { describe, expect, it } from 'vitest';
import { ADMIN_START_PATH, safeReturnTarget } from './return-target';

describe('safeReturnTarget (AC-01, AC-04)', () => {
  it('starts the Admin area at /admin', () => {
    expect(ADMIN_START_PATH).toBe('/admin');
  });

  it.each(['/admin', '/admin/issues/new', '/admin/no-such-page', '/admin/issues?year=2026'])(
    'returns an Admin area path unchanged: %s',
    (next) => {
      expect(safeReturnTarget(next)).toBe(next);
    },
  );

  it.each([
    undefined,
    '',
    'https://evil.example/admin',
    '//evil.example',
    '//evil.example/admin',
    '/\\evil',
    '/admin\\..\\x',
    '/ru/archive',
    '/',
    '/adminx',
    '/admin/../x',
    '/admin/./x',
    '/admin/%2e%2e/x',
    '%2F%2Fevil',
    'admin',
    '/admin/sign-in',
    '/admin/sign-in?next=/admin',
    '/admin/%',
    '/admin/\nx',
  ])('falls back to /admin for %s', (next) => {
    expect(safeReturnTarget(next)).toBe('/admin');
  });
});
