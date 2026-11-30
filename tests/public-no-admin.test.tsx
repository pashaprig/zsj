import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
  redirect: () => {
    throw new Error('redirect');
  },
  permanentRedirect: () => {
    throw new Error('redirect');
  },
  notFound: () => {
    throw new Error('notFound');
  },
}));

import { SiteHeader } from '@/components/site-header';
import { renderWithIntl } from './helpers/render';

/**
 * AC-06: the public site never leads to the Admin area — no /admin link, no password field, and
 * the Admin area exists in no language version (sad.md §6 flow 8).
 */
const ROOT = process.cwd();
const PUBLIC_SOURCES = ['src/app/[locale]', 'src/components', 'messages'];
const ADMIN_LINK = /\/admin(?![A-Za-z])/;
const PASSWORD_FIELD = /type\s*[=:]\s*\{?\s*["'`]password["'`]/;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** Problems in the given public source roots, as `<relative file>: <problem>`. */
export function findAdminTraces(roots: string[], base = ROOT): string[] {
  const problems: string[] = [];
  for (const root of roots) {
    for (const full of walk(path.join(base, root))) {
      const rel = path.relative(base, full).split(path.sep).join('/');
      if (/\.test\.tsx?$/.test(rel) || !/\.(tsx?|json)$/.test(rel)) continue;
      const text = readFileSync(full, 'utf8');
      if (ADMIN_LINK.test(text)) problems.push(`${rel}: mentions an /admin address`);
      if (PASSWORD_FIELD.test(text)) problems.push(`${rel}: has a password field`);
    }
  }
  return problems;
}

describe('public site never leads to the Admin area (AC-06)', () => {
  it('has no /admin address and no password field in public pages, components or messages', () => {
    expect(findAdminTraces(PUBLIC_SOURCES)).toEqual([]);
  });

  it('flags a public file that links to /admin', () => {
    const dir = path.join(ROOT, 'src/app/admin'); // any tree that does contain /admin addresses
    expect(findAdminTraces([path.relative(ROOT, dir)]).length).toBeGreaterThan(0);
  });

  it.each(['uk', 'ru'] as const)('renders the %s header without an Admin link', (locale) => {
    const html = renderWithIntl(locale, <SiteHeader />);
    expect(html).toContain('<header');
    expect(html).not.toMatch(/href="[^"]*\/admin/);
    expect(html).not.toContain('type="password"');
  });

  it('has no Admin area under any language version', () => {
    expect(existsSync(path.join(ROOT, 'src/app/[locale]/admin'))).toBe(false);
  });

  it('routes /ru/admin through locale routing (public not-found) and keeps /admin out of it', async () => {
    const { config } = await import('@/proxy');
    const matchers = (Array.isArray(config.matcher) ? config.matcher : [config.matcher]).map(
      (m) => new RegExp(`^${m}$`),
    );
    const handled = (p: string) => matchers.some((r) => r.test(p));
    expect(handled('/ru/admin')).toBe(true);
    expect(handled('/ru/admin/issues')).toBe(true);
    expect(handled('/admin')).toBe(false);
    expect(handled('/admin/issues')).toBe(false);
  });

  it('answers /ru/admin with the localized public not-found page (sad.md §6 flow 8, SCR-06, review F10)', async () => {
    // No admin segment under [locale], so /ru/admin and /ru/admin/issues fall to the catch-all page.
    const localeDir = path.join(ROOT, 'src/app/[locale]');
    expect(readdirSync(localeDir)).toContain('[...rest]');
    const { default: CatchAll } = await import('@/app/[locale]/[...rest]/page');
    for (const rest of [['admin'], ['admin', 'issues']]) {
      await expect(CatchAll({ params: Promise.resolve({ locale: 'ru', rest }) })).rejects.toThrow('notFound');
    }
    const { default: NotFound } = await import('@/app/[locale]/not-found');
    const html = renderWithIntl('ru', <NotFound />);
    expect(html).toContain('Страница не найдена');
    expect(html).not.toMatch(/type="password"/);
  });
});
