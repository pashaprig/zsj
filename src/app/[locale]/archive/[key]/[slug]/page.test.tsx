import { createTranslator } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../../../../../../tests/helpers/render';
import uk from '../../../../../../messages/uk.json';
import ru from '../../../../../../messages/ru.json';

const state = vi.hoisted(() => ({
  result: { kind: 'not_found' } as unknown,
  getArticlePage: vi.fn(),
  env: {} as Record<string, string | undefined>,
  notFound: vi.fn(),
  permanentRedirect: vi.fn(),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: () => {},
  getTranslations: async ({ locale, namespace }: { locale: 'uk' | 'ru'; namespace: string }) =>
    createTranslator({ locale, messages: locale === 'ru' ? ru : uk, namespace } as never),
  getLocale: async () => 'uk',
}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    state.notFound();
    throw new Error('NEXT_NOT_FOUND');
  },
  permanentRedirect: (url: string) => {
    state.permanentRedirect(url);
    throw new Error('NEXT_REDIRECT');
  },
  redirect: () => {
    throw new Error('plain redirect must not be used (308 required)');
  },
}));
vi.mock('@/modules/issues/server', () => ({ getArticlePage: (i: unknown) => state.getArticlePage(i) }));
vi.mock('@/shared/env', () => ({ getEnv: () => state.env }));
vi.mock('@/components/language-switcher', () => ({ LanguageSwitcher: () => null }));

import ArticlePage, * as pageModule from './page';

type Locale = 'uk' | 'ru';
type Link = { title: string; slug: string; issue: { key: string; label: string } };

const ISSUE11 = { key: '2026-11', label: '№11, 2026' };
const ISSUE9 = { key: '2026-09', label: '№9, 2026' };
const moreLink = (n: number): Link => ({ title: `Далі ${n}`, slug: `dali-${n}`, issue: ISSUE11 });
const similarLink = (n: number): Link => ({ title: `Схожа ${n}`, slug: `skhozha-${n}`, issue: ISSUE9 });
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

function page(over: Record<string, unknown> = {}) {
  return {
    kind: 'page',
    article: {
      title: 'Бронхіт: як допомогти собі вдома',
      body: [
        { kind: 'paragraph', text: 'Перший абзац статті.' },
        { kind: 'subheading', text: 'Що каже лікар' },
        { kind: 'paragraph', text: 'Другий абзац.' },
      ],
      seoTitle: 'Бронхіт вдома — ЗСЖ',
      seoDescription: 'Як допомогти собі при бронхіті вдома.',
      issue: ISSUE11,
      coverVersion: 'v3',
      more: range(3).map(moreLink),
      similar: range(2).map(similarLink),
      ...over,
    },
  };
}

const params = (locale: Locale, key = '2026-11', slug = 'bronhit') => ({ params: Promise.resolve({ locale, key, slug }) });
const render = async (locale: Locale, key?: string, slug?: string) =>
  renderWithIntl(locale, await ArticlePage(params(locale, key, slug)));
const meta = (locale: Locale, key?: string, slug?: string) => pageModule.generateMetadata(params(locale, key, slug));
const count = (html: string, text: string) => html.split(text).length - 1;
const anchors = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m): [string, string] => [m[1] ?? "", m[2] ?? ""]);

beforeEach(() => {
  state.getArticlePage.mockReset().mockImplementation(async () => state.result);
  state.notFound.mockReset();
  state.permanentRedirect.mockReset();
  state.env = { SITE_URL: 'https://zsj.example' };
  state.result = page();
});

describe('data source', () => {
  it('reads getArticlePage with the page locale as the language, the key and the slug', async () => {
    await render('ru', '2026-11', 'bronhit');
    expect(state.getArticlePage).toHaveBeenCalledWith({ language: 'ru', key: '2026-11', slug: 'bronhit' });
  });
});

describe('default state (AC-06, AC-18)', () => {
  it('shows the h1 title and the blocks: paragraph as <p>, subheading as <h2>', async () => {
    const html = await render('uk');
    expect(html).toMatch(/<h1\b[^>]*>Бронхіт: як допомогти собі вдома<\/h1>/);
    expect(html).toMatch(/<p\b[^>]*>Перший абзац статті\.<\/p>/);
    expect(html).toMatch(/<h2\b[^>]*>Що каже лікар<\/h2>/);
    expect(html).toMatch(/<p\b[^>]*>Другий абзац\.<\/p>/);
    const order = ['Перший абзац', 'Що каже лікар', 'Другий абзац'].map((t) => html.indexOf(t));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('shows the Cover thumbnail (alt="") beside «№11, 2026» as plain text before the title, not a link', async () => {
    const html = await render('uk');
    const top = html.slice(0, html.indexOf('<h1'));
    expect(top).toMatch(/<img [^>]*src="\/covers\/uk\/2026-11\/thumb"[^>]*alt=""|<img [^>]*alt=""[^>]*src="\/covers\/uk\/2026-11\/thumb"/);
    expect(top).toContain('№11, 2026');
    expect(top).not.toMatch(/<a\b/);
    expect(anchors(html).some(([href]) => href === '/archive/2026-11' || href.startsWith('/archive/2026-11?'))).toBe(false);
  });

  it('uses the Russian Cover and the Russian interface on the Russian version', async () => {
    state.result = page({ title: 'Бронхит дома' });
    const html = await render('ru');
    expect(html).toMatch(/<img [^>]*src="\/covers\/ru\/2026-11\/thumb"/);
    expect(html).toContain('Оформить подписку');
    expect(html).not.toContain('Оформити передплату');
  });

  it('shows block text literally, never as HTML', async () => {
    state.result = page({
      body: [
        { kind: 'paragraph', text: 'Текст <b>жирний</b> <script>x()</script>' },
        { kind: 'subheading', text: '<i>підзаголовок</i>' },
      ],
    });
    const html = await render('uk');
    expect(html).not.toContain('<b>жирний');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<i>підзаголовок');
    expect(html).toContain('&lt;b&gt;жирний&lt;/b&gt;');
    expect(html).toMatch(/<h2\b[^>]*>&lt;i&gt;підзаголовок&lt;\/i&gt;<\/h2>/);
  });

  it('never shows tags (AC-13b)', async () => {
    const p = page() as { article: Record<string, unknown> };
    p.article.tags = ['гіпертонія'];
    state.result = p;
    expect(await render('uk')).not.toContain('гіпертонія');
  });
});

describe('end block: calls (AC-06)', () => {
  it('shows the Subscribe call to the Subscription page and, with ORDER_PHONE, the offer with a tel: button after the text', async () => {
    state.env = { ORDER_PHONE: '+380 44 000 00 00' };
    const html = await render('uk');
    expect(count(html, 'Оформити передплату')).toBe(1);
    expect(html).toMatch(/<a [^>]*href="\/subscription"[^>]*>Оформити передплату<\/a>/);
    expect(html).toContain('Замовте весь номер за телефоном:');
    expect(html).toMatch(/<a [^>]*href="tel:\+380 44 000 00 00"[^>]*>\+380 44 000 00 00<\/a>/);
    expect(html.indexOf('Оформити передплату')).toBeGreaterThan(html.indexOf('Другий абзац'));
    expect(html.indexOf('Замовте весь номер')).toBeGreaterThan(html.indexOf('Другий абзац'));
  });

  it('links the Subscribe call to SUBSCRIPTION_URL when configured', async () => {
    state.env = { SUBSCRIPTION_URL: 'https://example.com/subscribe' };
    const html = await render('uk');
    expect(html).toMatch(/<a [^>]*href="https:\/\/example\.com\/subscribe"[^>]*>Оформити передплату<\/a>/);
    expect(html).not.toContain('href="/subscription"');
  });

  it('renders no phone offer when ORDER_PHONE is not configured, the Subscribe call stays', async () => {
    const html = await render('uk');
    expect(html).not.toContain('Замовте весь номер');
    expect(html).not.toContain('tel:');
    expect(count(html, 'Оформити передплату')).toBe(1);
  });
});

describe('«Ще з цього номера» (AC-08, AC-09)', () => {
  it('lists 3 articles without a <details> when there are 10 or fewer', async () => {
    const html = await render('uk');
    expect(html).toMatch(/<h2\b[^>]*>Ще з цього номера<\/h2>/);
    expect(html).not.toContain('<details');
    expect(html).not.toContain('Показати всі');
    expect(anchors(html).filter(([href]) => href.startsWith('/archive/2026-11/dali-'))).toHaveLength(3);
    expect(html).toMatch(/<a [^>]*href="\/archive\/2026-11\/dali-1"[^>]*>[\s\S]*Далі 1/);
  });

  it('shows exactly 10 outside and the rest in a native <details> «Показати всі (12)», in order, with «Згорнути»', async () => {
    state.result = page({ more: range(12).map(moreLink) });
    const html = await render('uk');
    const details = html.match(/<details\b[\s\S]*?<\/details>/)?.[0] ?? '';
    expect(details).toContain('Показати всі (12)');
    expect(html).toContain('Згорнути');
    expect(details).toContain('Далі 11');
    expect(details).toContain('Далі 12');
    expect(details).not.toContain('Далі 10');
    const outside = html.replace(details, '');
    for (const n of range(10)) expect(outside).toContain(`Далі ${n}`);
    expect(outside).not.toContain('Далі 11');
    expect(html.indexOf('Далі 10')).toBeLessThan(html.indexOf('Далі 11'));
    expect(html.indexOf('Далі 11')).toBeLessThan(html.indexOf('Далі 12'));
    expect(html.match(/<details\b/g)).toHaveLength(1);
  });

  it('has no <details> for exactly 10', async () => {
    state.result = page({ more: range(10).map(moreLink) });
    expect(await render('uk')).not.toContain('<details');
  });

  it('links Russian-variant articles under /ru/archive on the Russian version', async () => {
    const html = await render('ru');
    expect(anchors(html).filter(([href]) => href.startsWith('/ru/archive/2026-11/dali-'))).toHaveLength(3);
    expect(html).not.toContain('href="/archive/');
  });
});

describe('«Схожі статті» (AC-08)', () => {
  it('shows the similar articles, each with its own muted issue label, linking to their pages', async () => {
    const html = await render('uk');
    expect(html).toMatch(/<h2\b[^>]*>Схожі статті<\/h2>/);
    expect(html).toMatch(/<a [^>]*href="\/archive\/2026-09\/skhozha-1"[^>]*>[\s\S]*Схожа 1/);
    expect(count(html, '№9, 2026')).toBe(2);
    expect(html.indexOf('Схожі статті')).toBeGreaterThan(html.indexOf('Ще з цього номера'));
  });

  it('shows at most 5 similar articles', async () => {
    state.result = page({ similar: range(7).map(similarLink) });
    const html = await render('uk');
    expect(anchors(html).filter(([href]) => href.startsWith('/archive/2026-09/'))).toHaveLength(5);
  });
});

describe('empty lists', () => {
  it('leaves out «Схожі статті» and its heading when similar is empty; the calls still show', async () => {
    state.env = { ORDER_PHONE: '+380 44 000 00 00' };
    state.result = page({ similar: [] });
    const html = await render('uk');
    expect(html).not.toContain('Схожі статті');
    expect(html).toContain('Ще з цього номера');
    expect(html).toContain('Оформити передплату');
    expect(html).toContain('Замовте весь номер');
  });

  it('leaves out «Ще з цього номера» and its heading when more is empty', async () => {
    state.result = page({ more: [] });
    const html = await render('uk');
    expect(html).not.toContain('Ще з цього номера');
    expect(html).toContain('Схожі статті');
  });

  it('with both empty the end block is the calls only', async () => {
    state.env = { ORDER_PHONE: '+380 44 000 00 00' };
    state.result = page({ more: [], similar: [] });
    const html = await render('uk');
    expect(html).not.toContain('Ще з цього номера');
    expect(html).not.toContain('Схожі статті');
    expect(html).not.toContain('<details');
    expect(html).toContain('Оформити передплату');
    expect(html).toContain('Замовте весь номер');
  });
});

describe('moved and not found (AC-07, AC-15b)', () => {
  it('moved: permanentRedirect (308) to the new slug on the Ukrainian version', async () => {
    state.result = { kind: 'moved', slug: 'novyi-slug' };
    await expect(render('uk', '2026-11', 'old')).rejects.toThrow('NEXT_REDIRECT');
    expect(state.permanentRedirect).toHaveBeenCalledWith('/archive/2026-11/novyi-slug');
    expect(state.notFound).not.toHaveBeenCalled();
  });

  it('moved: permanentRedirect to /ru/archive/<key>/<current> on the Russian version', async () => {
    state.result = { kind: 'moved', slug: 'novyi-slug' };
    await expect(render('ru', '2026-11', 'old')).rejects.toThrow('NEXT_REDIRECT');
    expect(state.permanentRedirect).toHaveBeenCalledWith('/ru/archive/2026-11/novyi-slug');
  });

  it('not_found: notFound() (SCR-03), never a page', async () => {
    state.result = { kind: 'not_found' };
    await expect(render('uk', '2026-11', 'nope')).rejects.toThrow('NEXT_NOT_FOUND');
    expect(state.notFound).toHaveBeenCalledTimes(1);
    expect(state.permanentRedirect).not.toHaveBeenCalled();
  });
});

describe('generateMetadata (AC-19, AC-18)', () => {
  it('carries the search-engine title and description, also for Open Graph', async () => {
    const m = await meta('uk');
    expect(m.title).toBe('Бронхіт вдома — ЗСЖ');
    expect(m.description).toBe('Як допомогти собі при бронхіті вдома.');
    expect(m.openGraph?.title).toBe('Бронхіт вдома — ЗСЖ');
    expect(m.openGraph?.description).toBe('Як допомогти собі при бронхіті вдома.');
  });

  it('uses the variant’s FULL Cover as og:image (relative path resolved by metadataBase, or absolute)', async () => {
    const m = await meta('uk');
    const images = [m.openGraph?.images].flat().filter(Boolean).map((i) => (typeof i === 'object' && i && 'url' in i ? String((i as { url: unknown }).url) : String(i)));
    expect(images).toHaveLength(1);
    expect(images[0]).toMatch(/(^|\/\/[^/]+)\/covers\/uk\/2026-11\/full(\?.*)?$/);
    expect(images[0]).not.toContain('thumb');
  });

  it('resolves the relative og:image and canonical against SITE_URL through metadataBase', async () => {
    const m = await meta('uk');
    expect(String(m.metadataBase)).toBe('https://zsj.example/');
  });

  it('uses the Russian Cover for a Russian-variant article', async () => {
    const m = await meta('ru');
    expect(JSON.stringify(m.openGraph?.images)).toContain('/covers/ru/2026-11/full');
  });

  it('has the canonical = this address and no language alternates', async () => {
    const uk = await meta('uk', '2026-11', 'bronhit');
    expect(uk.alternates?.canonical).toBe('/archive/2026-11/bronhit');
    expect(uk.alternates?.languages).toBeUndefined();
    const ru = await meta('ru', '2026-11', 'bronhit');
    expect(ru.alternates?.canonical).toBe('/ru/archive/2026-11/bronhit');
    expect(ru.alternates?.languages).toBeUndefined();
  });

  it('is indexable (no noindex robots)', async () => {
    const m = await meta('uk');
    expect(JSON.stringify(m.robots ?? {})).not.toMatch(/"index":false|noindex/);
  });

  it('reads the page for metadata with the locale language, key and slug', async () => {
    await meta('ru', '2026-11', 'bronhit');
    expect(state.getArticlePage).toHaveBeenCalledWith({ language: 'ru', key: '2026-11', slug: 'bronhit' });
  });

  it('leaves metadata out (no throw of redirect) when the article is moved or missing', async () => {
    state.result = { kind: 'not_found' };
    await expect(meta('uk')).resolves.toBeDefined();
    state.result = { kind: 'moved', slug: 'x' };
    await expect(meta('uk')).resolves.toBeDefined();
    expect(state.permanentRedirect).not.toHaveBeenCalled();
  });
});

describe('caching (screens SCR-02: rendered per request)', () => {
  it('is rendered per request, never cached', () => {
    expect((pageModule as { dynamic?: string }).dynamic).toBe('force-dynamic');
  });
});
