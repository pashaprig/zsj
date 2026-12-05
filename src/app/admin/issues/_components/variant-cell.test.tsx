import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { VariantCell } from './variant-cell';

const V = '0193a3c0-0000-7000-8000-00000000000b';

describe('SCR-07 VariantCell article actions (T20; AC-10, AC-15)', () => {
  it('«no articles yet»: «Завантажити статті» is a live link to the upload page, not a disabled placeholder', () => {
    const html = renderToStaticMarkup(
      <VariantCell issueKey="2026-12" language="uk" variant={{ state: 'no_articles', variantId: V, coverVersion: 'v1' }} />,
    );
    expect(html).toMatch(/<a[^>]*href="\/admin\/issues\/2026-12\/uk\/articles"[^>]*>Завантажити статті<\/a>/);
    expect(html).not.toMatch(/\sdisabled(=|[\s>])/);
    expect(html).not.toContain('З’явиться з завантаженням статей');
    expect(html).toContain('Ще без статей');
  });

  it('«published»: the real count and «Замінити статті» linking to the same address', () => {
    const html = renderToStaticMarkup(
      <VariantCell
        issueKey="2026-11"
        language="ru"
        variant={{ state: 'published', variantId: V, coverVersion: 'v7', articleCount: 78 }}
      />,
    );
    expect(html).toContain('Опубліковано, 78 статей');
    expect(html).toMatch(/<a[^>]*href="\/admin\/issues\/2026-11\/ru\/articles"[^>]*>Замінити статті<\/a>/);
    expect(html).not.toMatch(/\sdisabled(=|[\s>])/);
    expect(html).not.toContain('href="/admin/issues/2026-11/ru/delete"');
  });

  it('«no variant» has no articles link', () => {
    const html = renderToStaticMarkup(<VariantCell issueKey="2026-12" language="ru" variant={{ state: 'none' }} />);
    expect(html).not.toContain('/articles');
  });
});
