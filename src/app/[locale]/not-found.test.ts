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

  it('offers search first and the archive second (AC-07), in both languages', () => {
    const uk = renderWithIntl('uk', createElement(NotFound));
    expect([...uk.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].map((m) => [m[1], m[2]])).toEqual([
      ['/search', 'Пошук'],
      ['/archive', 'До архіву'],
    ]);
    const ru = renderWithIntl('ru', createElement(NotFound));
    expect([...ru.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1])).toEqual(['/ru/search', '/ru/archive']);
  });

  it('offers exactly two links and echoes nothing from the address', () => {
    const html = renderWithIntl('ru', createElement(NotFound));
    expect(html.match(/<a /g)).toHaveLength(2);
    expect(html).not.toMatch(/\d{4}/);
  });
});
