import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '../../../tests/helpers/render';
import NotFound from './not-found';

describe('«page not found» page (SCR-03, AC-03, AC-06)', () => {
  it('renders the Ukrainian heading, sentence and a link to /archive', () => {
    const html = renderWithIntl('uk', createElement(NotFound));
    expect(html).toContain('<h1');
    expect(html).toContain('Сторінку не знайдено');
    expect(html).toMatch(/<a[^>]+href="\/archive"[^>]*>[^<]*До архіву/);
  });

  it('renders the Russian heading, sentence and a link to /ru/archive', () => {
    const html = renderWithIntl('ru', createElement(NotFound));
    expect(html).toContain('Страница не найдена');
    expect(html).toMatch(/<a[^>]+href="\/ru\/archive"[^>]*>[^<]*В архив/);
  });

  it('offers exactly one link and echoes nothing from the address', () => {
    const html = renderWithIntl('ru', createElement(NotFound));
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).not.toMatch(/\d{4}/);
  });
});
