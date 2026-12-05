import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../../tests/helpers/render';
import { SiteHeader } from './site-header';
import { SubscribeCall } from './subscribe-call';
import { PhoneOrderCall } from './phone-order-call';

// LanguageSwitcher is a client component bound to the Next router; it is not under test here.
vi.mock('./language-switcher', () => ({ LanguageSwitcher: () => null }));

const anchors = (html: string) => [...html.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]);

describe('SiteHeader search link (AC-06/AC-07 entry)', () => {
  it('lists «Пошук» first in the navigation, leading to /search (uk)', () => {
    const html = renderWithIntl('uk', <SiteHeader />);
    const nav = html.match(/<nav[^>]*>(.*?)<\/nav>/)?.[1] ?? '';
    const links = [...nav.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]);
    expect(links[0]).toEqual(['/search', 'Пошук']);
    expect(links.slice(1)).toEqual([
      ['/advertising', 'Реклама'],
      ['/subscription', 'Передплата'],
    ]);
  });

  it('leads «Поиск» to /ru/search on the Russian version', () => {
    const html = renderWithIntl('ru', <SiteHeader />);
    expect(html).toMatch(/<a [^>]*href="\/ru\/search"[^>]*>Поиск<\/a>/);
  });
});

describe('SubscribeCall with a configured address (props: subscriptionUrl)', () => {
  const url = 'https://example.com/subscribe';

  it('is an external link with rel="noopener" when subscriptionUrl is set', () => {
    const html = renderWithIntl('uk', <SubscribeCall subscriptionUrl={url} />);
    const tags = anchors(html);
    expect(tags).toHaveLength(1);
    expect(tags[0]).toContain(`href="${url}"`);
    expect(tags[0]).toMatch(/rel="[^"]*noopener[^"]*"/);
    expect(html).toContain('Оформити передплату');
    expect(html).not.toContain('/subscription');
  });

  it('keeps the link to the Subscription page when subscriptionUrl is empty or absent', () => {
    for (const props of [{}, { subscriptionUrl: undefined }, { subscriptionUrl: '' }]) {
      expect(renderWithIntl('uk', <SubscribeCall {...props} />)).toMatch(/<a [^>]*href="\/subscription"[^>]*>Оформити передплату<\/a>/);
      expect(renderWithIntl('ru', <SubscribeCall {...props} />)).toMatch(/<a [^>]*href="\/ru\/subscription"[^>]*>/);
    }
  });
});

describe('PhoneOrderCall (AC-06, props: phone)', () => {
  const phone = '+380441234567';

  it('renders the Ukrainian offer with the phone shown and a tel: button', () => {
    const html = renderWithIntl('uk', <PhoneOrderCall phone={phone} />);
    expect(html).toContain('Замовте весь номер за телефоном');
    const tags = anchors(html);
    expect(tags).toHaveLength(1);
    expect(tags[0]).toContain(`href="tel:${phone}"`);
    expect(html).toMatch(/<a [^>]*>[^<]*\+380441234567[^<]*<\/a>/);
  });

  it('renders the offer on the Russian version too, with the same tel: link and no locale prefix', () => {
    const html = renderWithIntl('ru', <PhoneOrderCall phone={phone} />);
    expect(html).toContain(`href="tel:${phone}"`);
    expect(html).not.toContain('/ru/');
    expect(html).not.toContain('Замовте');
  });

  it('renders nothing when the phone is empty or absent', () => {
    for (const props of [{}, { phone: undefined }, { phone: '' }]) {
      expect(renderWithIntl('uk', <PhoneOrderCall {...props} />)).toBe('');
    }
  });
});
