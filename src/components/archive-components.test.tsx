import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '../../tests/helpers/render';
import { IssueTile } from './issue-tile';
import { SubscribeCall } from './subscribe-call';
import { YearSwitcher } from './year-switcher';

describe('IssueTile', () => {
  const tile = (eager: boolean, label = '№7–8, 2026') =>
    renderWithIntl(
      'ru',
      <IssueTile href="/archive/2026-07-08" label={label} thumbUrl="/covers/ru/2026-07-08/thumb" eager={eager} />,
    );

  it('is one link to the Issue page wrapping the thumbnail and the caption (AC-01)', () => {
    const html = tile(true);
    expect(html.match(/<a /g)).toHaveLength(1);
    // the thumbnail and caption sit inside the one link (React may hoist an image preload before it)
    expect(html).toMatch(/<a [^>]*href="\/ru\/archive\/2026-07-08"[^>]*><img [^>]*>.*№7–8, 2026.*<\/a>$/);
    expect(html).toMatch(/<img [^>]*src="\/covers\/ru\/2026-07-08\/thumb"/);
    expect(html).toMatch(/<img [^>]*alt="№7–8, 2026"/);
    expect(html).toMatch(/>№7–8, 2026</);
  });

  it('always reserves the box with width and height; eager first row, lazy otherwise', () => {
    for (const eager of [true, false]) {
      const html = tile(eager);
      expect(html).toMatch(/<img [^>]*width="\d+"/);
      expect(html).toMatch(/<img [^>]*height="\d+"/);
      expect(html).toContain(`loading="${eager ? 'eager' : 'lazy'}"`);
    }
  });

  it('renders a label with markup characters as text, never as HTML', () => {
    const html = tile(false, '<b>x</b>');
    expect(html).not.toContain('<b>');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });
});

describe('YearSwitcher', () => {
  it('links every year to its archive page, newest first, and marks the current one (AC-02)', () => {
    const html = renderWithIntl('uk', <YearSwitcher years={[2026, 2025, 2024]} current={2025} />);
    expect(html).toMatch(/^<nav [^>]*aria-label="Роки"/);
    const links = [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>(\d{4})<\/a>/g)].map((m) => [m[1], m[2]]);
    expect(links).toEqual([
      ['/archive/2026', '2026'],
      ['/archive/2025', '2025'],
      ['/archive/2024', '2024'],
    ]);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/<a [^>]*aria-current="page"[^>]*>2025</);
  });

  it('keeps the locale prefix on the Russian site and wraps', () => {
    const html = renderWithIntl('ru', <YearSwitcher years={[2026]} current={2026} />);
    expect(html).toContain('href="/ru/archive/2026"');
    expect(html).toContain('aria-label="Годы"');
    expect(html).toContain('flex-wrap');
  });
});

describe('SubscribeCall', () => {
  it('links to the Subscription page in the site language (AC-01)', () => {
    expect(renderWithIntl('uk', <SubscribeCall />)).toMatch(/<a [^>]*href="\/subscription"[^>]*>Оформити передплату<\/a>/);
    expect(renderWithIntl('ru', <SubscribeCall />)).toMatch(
      /<a [^>]*href="\/ru\/subscription"[^>]*>Оформить подписку<\/a>/,
    );
  });
});
