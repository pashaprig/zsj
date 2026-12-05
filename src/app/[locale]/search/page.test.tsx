import { createTranslator } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../../../../tests/helpers/render';
import uk from '../../../../messages/uk.json';
import ru from '../../../../messages/ru.json';

const state = vi.hoisted(() => ({
  outcome: { kind: 'nothing' } as unknown,
  cards: [] as unknown[],
  search: vi.fn(),
  cardsFor: vi.fn(),
  env: {} as Record<string, string | undefined>,
  realIp: '203.0.113.7' as string | null,
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: () => {},
  getTranslations: async ({ locale, namespace }: { locale: 'uk' | 'ru'; namespace: string }) =>
    createTranslator({ locale, messages: locale === 'ru' ? ru : uk, namespace } as never),
  getLocale: async () => 'uk',
}));
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (n: string) => (n.toLowerCase() === 'x-real-ip' ? state.realIp : null) }),
}));
vi.mock('@/modules/auth', () => ({ addressKey: (raw?: string) => `key:${raw}` }));
vi.mock('@/modules/search/server', () => ({ searchArticles: (i: unknown) => state.search(i) }));
vi.mock('@/modules/issues/server', () => ({ cardsFor: (ids: string[]) => state.cardsFor(ids) }));
vi.mock('@/shared/env', () => ({ getEnv: () => state.env }));
vi.mock('@/components/language-switcher', () => ({ LanguageSwitcher: () => null }));

import SearchPage, * as pageModule from './page';

type Locale = 'uk' | 'ru';
type Card = {
  articleId: string;
  title: string;
  language: Locale;
  slug: string;
  issue: { key: string; label: string };
  coverVersion: string;
};

const card = (n: number, language: Locale = 'uk'): Card => ({
  articleId: `a${n}`,
  title: `Стаття ${n}`,
  language,
  slug: `stattia-${n}`,
  issue: { key: '2026-11', label: '№11, 2026' },
  coverVersion: 'v1',
});
const hit = (n: number) => ({ articleId: `a${n}`, excerpt: `уривок ${n}` });

async function render(locale: Locale, q?: string | string[]) {
  const searchParams = Promise.resolve(q === undefined ? {} : { q });
  return renderWithIntl(locale, await SearchPage({ params: Promise.resolve({ locale }), searchParams }));
}

const SUBSCRIBE = 'Оформити передплату';
const count = (html: string, text: string) => html.split(text).length - 1;
const inputTag = (html: string) => html.match(/<input\b[^>]*name="q"[^>]*>/)?.[0] ?? '';

function setOutcome(outcome: unknown, cards: Card[] = []) {
  state.outcome = outcome;
  state.cards = cards;
}

beforeEach(() => {
  state.search.mockReset().mockImplementation(async () => state.outcome);
  state.cardsFor.mockReset().mockImplementation(async (ids: string[]) => state.cards.filter((c) => ids.includes((c as Card).articleId)));
  state.env = {};
  state.realIp = '203.0.113.7';
  setOutcome({ kind: 'nothing' });
});

describe('SCR-01 default state (no q)', () => {
  it('shows the h1, an empty autofocused search field with a label, the hint and the submit button; searches nothing', async () => {
    const html = await render('uk');
    expect(html).toContain('Пошук статей');
    expect(html).toMatch(/<h1\b[^>]*>Пошук статей<\/h1>/);
    expect(html).toMatch(/<form\b[^>]*role="search"/);
    expect(html).toMatch(/<form\b[^>]*method="get"/i);
    const input = inputTag(html);
    expect(input).toContain('type="search"');
    expect(input).toContain('autofocus');
    expect(input).not.toMatch(/value="[^"]+"/);
    expect(input).not.toContain('maxLength');
    expect(input).not.toContain('maxlength');
    expect(input).not.toContain('aria-invalid');
    expect(html).toContain('Ваше питання');
    expect(html).toContain('Опишіть питання своїми словами, наприклад: як знизити тиск без ліків');
    expect(html).toContain('Шукати');
    expect(state.search).not.toHaveBeenCalled();
    expect(state.cardsFor).not.toHaveBeenCalled();
  });

  it('has no Subscribe call, no alert and no cards', async () => {
    const html = await render('uk');
    expect(html).not.toContain(SUBSCRIBE);
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain('/covers/');
  });
});

describe('searching (AC-05: the language is the page locale; AC-03b: the address key)', () => {
  it('calls searchArticles with the locale, the question and the key of x-real-ip', async () => {
    await render('uk', 'як знизити тиск без ліків');
    expect(state.search).toHaveBeenCalledTimes(1);
    expect(state.search).toHaveBeenCalledWith({ language: 'uk', question: 'як знизити тиск без ліків', addressKey: 'key:203.0.113.7' });
  });

  it('searches the Russian version in Russian, whatever alphabet the question is in', async () => {
    await render('ru', 'як знизити тиск');
    expect(state.search).toHaveBeenCalledWith({ language: 'ru', question: 'як знизити тиск', addressKey: 'key:203.0.113.7' });
  });

  it('passes a missing address header through to addressKey as undefined', async () => {
    state.realIp = null;
    await render('uk', 'тиск');
    expect(state.search).toHaveBeenCalledWith({ language: 'uk', question: 'тиск', addressKey: 'key:undefined' });
  });

  it('searches with an empty q (the invalid_question state, not the default state)', async () => {
    setOutcome({ kind: 'invalid_question' });
    const html = await render('uk', '');
    expect(state.search).toHaveBeenCalledWith(expect.objectContaining({ question: '' }));
    expect(html).toContain('Питання має містити від 1 до 200 символів тексту');
  });
});

describe('found (AC-01)', () => {
  const found = { kind: 'found', language: 'uk', fallback: false, hits: [hit(2), hit(1), hit(3)] };

  it('lists the cards in hit order, with title link, Excerpt in «…», label and thumbnail; keeps the question in the field', async () => {
    setOutcome(found, [card(1), card(2), card(3)]);
    const html = await render('uk', 'як знизити тиск без ліків');
    expect(state.cardsFor).toHaveBeenCalledWith(['a2', 'a1', 'a3']);
    const order = ['Стаття 2', 'Стаття 1', 'Стаття 3'].map((t) => html.indexOf(t));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toMatch(/<a [^>]*href="\/archive\/2026-11\/stattia-2"[^>]*>[^<]*Стаття 2/);
    expect(html).toContain('«уривок 2»');
    expect(html).toContain('№11, 2026');
    expect(html).toMatch(/<img [^>]*src="\/covers\/uk\/2026-11\/thumb"[^>]*alt=""/);
    expect(inputTag(html)).toContain('value="як знизити тиск без ліків"');
    expect(html).not.toContain('role="alert"');
  });

  it('shows an ordered list, exactly one Subscribe call and no cover loaded lazily for the first 3 cards', async () => {
    const ten = Array.from({ length: 10 }, (_, i) => i + 1);
    setOutcome({ ...found, hits: ten.map(hit) }, ten.map((n) => card(n)));
    const html = await render('uk', 'тиск');
    expect(html).toMatch(/<ol\b/);
    expect(html.match(/<li\b/g)).toHaveLength(10);
    expect(count(html, SUBSCRIBE)).toBe(1);
    const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
    expect(imgs).toHaveLength(10);
    imgs.forEach((img, i) => expect(img).toContain(i < 3 ? 'loading="eager"' : 'loading="lazy"'));
  });

  it('leaves out a hit whose card is missing from cardsFor', async () => {
    setOutcome(found, [card(1), card(3)]);
    const html = await render('uk', 'тиск');
    expect(html).not.toContain('Стаття 2');
    expect(html).not.toContain('уривок 2');
    expect(html.match(/<li\b/g)).toHaveLength(2);
  });

  it('shows the Excerpt as plain text, never as HTML', async () => {
    setOutcome({ ...found, hits: [{ articleId: 'a1', excerpt: '<b>жирний</b> <script>x()</script>' }] }, [card(1)]);
    const html = await render('uk', 'тиск');
    expect(html).not.toContain('<b>жирний');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;b&gt;жирний&lt;/b&gt;');
  });

  it('never shows tags (AC-13b)', async () => {
    setOutcome(found, [{ ...card(1), tags: ['гіпертонія'] } as Card]);
    const html = await render('uk', 'тиск');
    expect(html).not.toContain('гіпертонія');
  });

  it('links the Subscribe call to SUBSCRIPTION_URL when configured, else to the Subscription page', async () => {
    setOutcome(found, [card(1)]);
    state.env = { SUBSCRIPTION_URL: 'https://example.com/subscribe' };
    const external = await render('uk', 'тиск');
    expect(external).toMatch(/<a [^>]*href="https:\/\/example\.com\/subscribe"[^>]*rel="[^"]*noopener[^"]*"[^>]*>Оформити передплату<\/a>|<a [^>]*rel="[^"]*noopener[^"]*"[^>]*href="https:\/\/example\.com\/subscribe"[^>]*>Оформити передплату<\/a>/);
    state.env = {};
    const internal = await render('uk', 'тиск');
    expect(internal).toMatch(/<a [^>]*href="\/subscription"[^>]*>Оформити передплату<\/a>/);
  });

  it('links cards of the Russian version to /ru/archive and shows the Russian Subscribe call there', async () => {
    setOutcome({ kind: 'found', language: 'ru', fallback: false, hits: [hit(1)] }, [card(1, 'ru')]);
    const html = await render('ru', 'давление');
    expect(html).toMatch(/<a [^>]*href="\/ru\/archive\/2026-11\/stattia-1"/);
    expect(html).toMatch(/<img [^>]*src="\/covers\/ru\/2026-11\/thumb"/);
    expect(html).not.toContain('Українською нічого не знайдено');
    expect(count(html, '/ru/subscription')).toBe(1);
  });

  it('shows a script in q only as text inside the field', async () => {
    setOutcome(found, [card(1)]);
    const html = await render('uk', '<script>alert(1)</script>');
    expect(html).not.toContain('<script>alert');
    expect(inputTag(html)).toContain('value="&lt;script&gt;alert(1)&lt;/script&gt;"');
  });
});

describe('found — Russian fallback on the Ukrainian version (AC-05, AC-18)', () => {
  const fallback = { kind: 'found', language: 'ru', fallback: true, hits: [hit(1), hit(2)] };

  it('shows the notice, cards linking to /ru/archive/… carrying lang="ru", then one Subscribe call', async () => {
    setOutcome(fallback, [card(1, 'ru'), card(2, 'ru')]);
    const html = await render('uk', 'бронхіт у дітей');
    expect(html).toMatch(/role="alert"[^>]*>[\s\S]*Українською нічого не знайдено\. Ці статті — російською мовою\./);
    expect(html).toMatch(/<a [^>]*href="\/ru\/archive\/2026-11\/stattia-1"/);
    expect(html).toMatch(/<a [^>]*href="\/ru\/archive\/2026-11\/stattia-2"/);
    expect(html).not.toContain('href="/archive/2026-11/');
    expect(count(html, 'lang="ru"')).toBeGreaterThanOrEqual(2);
    expect(html).toMatch(/<img [^>]*src="\/covers\/ru\/2026-11\/thumb"/);
    expect(count(html, SUBSCRIBE)).toBe(1);
    expect(inputTag(html)).toContain('value="бронхіт у дітей"');
    expect(html.indexOf('Українською нічого')).toBeLessThan(html.indexOf('Стаття 1'));
  });

  it('does not carry lang="ru" on Ukrainian cards or show the notice for a normal result', async () => {
    setOutcome({ kind: 'found', language: 'uk', fallback: false, hits: [hit(1)] }, [card(1)]);
    const html = await render('uk', 'тиск');
    expect(html).not.toContain('lang="ru"');
    expect(html).not.toContain('Українською нічого не знайдено');
  });
});

describe('empty — nothing found (AC-04)', () => {
  it('shows the sentence, «До архіву» to /archive and one Subscribe call; no cards; keeps the question', async () => {
    setOutcome({ kind: 'nothing' });
    const html = await render('uk', 'ремонт автомобіля');
    expect(html).toContain('Нічого не знайдено. Можливо, газета ще не писала про це.');
    expect(html).toMatch(/<a [^>]*href="\/archive"[^>]*>До архіву<\/a>/);
    expect(count(html, SUBSCRIBE)).toBe(1);
    expect(html).not.toMatch(/<ol\b/);
    expect(html).not.toContain('/covers/');
    expect(inputTag(html)).toContain('value="ремонт автомобіля"');
    expect(state.cardsFor).not.toHaveBeenCalled();
  });

  it('links «В архив» to /ru/archive on the Russian version', async () => {
    setOutcome({ kind: 'nothing' });
    const html = await render('ru', 'ремонт');
    expect(html).toMatch(/<a [^>]*href="\/ru\/archive"/);
  });
});

describe('validation (AC-02)', () => {
  it('keeps the whole typed text, marks the field invalid and links the message by aria-describedby; no maxLength', async () => {
    setOutcome({ kind: 'invalid_question' });
    const long = 'я'.repeat(300);
    const html = await render('uk', long);
    const input = inputTag(html);
    expect(input).toContain(`value="${long}"`);
    expect(input).toContain('aria-invalid="true"');
    expect(input.toLowerCase()).not.toContain('maxlength');
    const id = input.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toMatch(new RegExp(`id="${id}"[^>]*>[^<]*Питання має містити від 1 до 200 символів тексту`));
  });

  it('shows no results area, no Subscribe call and no archive button', async () => {
    setOutcome({ kind: 'invalid_question' });
    const html = await render('uk', '?!?!');
    expect(html).not.toContain(SUBSCRIBE);
    expect(html).not.toContain('До архіву');
    expect(html).not.toMatch(/<ol\b/);
    expect(html).not.toContain('Нічого не знайдено');
    expect(state.cardsFor).not.toHaveBeenCalled();
  });
});

describe('error states (AC-03b, AC-03)', () => {
  it('too many searches: a default Alert under the field, the question kept, no cards or Subscribe call', async () => {
    setOutcome({ kind: 'too_many' });
    const html = await render('uk', 'тиск');
    expect(html).toMatch(/role="alert"[^>]*>[\s\S]*Забагато пошуків\. Спробуйте ще раз за хвилину\./);
    expect(html).not.toContain('border-destructive');
    expect(inputTag(html)).toContain('value="тиск"');
    expect(html).not.toContain(SUBSCRIBE);
    expect(html).not.toContain('aria-invalid');
  });

  it('unavailable: a default Alert with «До архіву» to /archive, no provider message, the question kept', async () => {
    setOutcome({ kind: 'unavailable' });
    const html = await render('uk', 'тиск');
    expect(html).toMatch(/role="alert"[^>]*>[\s\S]*Пошук тимчасово недоступний\. Тим часом перегляньте архів номерів\./);
    expect(html).not.toContain('border-destructive');
    expect(html).toMatch(/<a [^>]*href="\/archive"[^>]*>До архіву<\/a>/);
    expect(inputTag(html)).toContain('value="тиск"');
    expect(html).not.toContain(SUBSCRIBE);
  });
});

describe('metadata and caching (spec §6.1 search-spam, sad.md §8)', () => {
  const meta = async (locale: Locale, q?: string) =>
    pageModule.generateMetadata({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(q === undefined ? {} : { q }) });

  it('has the constant title «Пошук — ЗСЖ» / «Поиск — ЗОЖ», never the question', async () => {
    expect((await meta('uk')).title).toBe('Пошук — ЗСЖ');
    expect((await meta('uk', 'як знизити тиск')).title).toBe('Пошук — ЗСЖ');
    expect((await meta('ru', 'давление')).title).toBe('Поиск — ЗОЖ');
    expect(JSON.stringify(await meta('uk', 'як знизити тиск'))).not.toContain('тиск');
  });

  it('asks search engines not to list the page', async () => {
    const m = await meta('uk', 'тиск');
    expect(m.robots).toMatchObject({ index: false });
  });

  it('is rendered per request (never cached)', () => {
    expect((pageModule as { dynamic?: string }).dynamic).toBe('force-dynamic');
  });

  it('does not put the question into the rendered title or head', async () => {
    setOutcome({ kind: 'nothing' });
    const html = await render('uk', 'унікальнеслово');
    expect(html).not.toMatch(/<title>[^<]*унікальнеслово/);
  });
});
