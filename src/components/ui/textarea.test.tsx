import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Textarea } from './textarea';

/** shadcn Textarea, adapted to this repo's tokens like Input (T22). */
describe('Textarea', () => {
  it('renders a native textarea carrying the given attributes, rows and text as text', () => {
    const html = renderToStaticMarkup(<Textarea name="blockText" rows={4} defaultValue="<b>жирный</b>" />);
    expect(html).toMatch(/^<textarea\b/);
    expect(html).toMatch(/name="blockText"/);
    expect(html).toMatch(/rows="4"/);
    expect(html).toContain('&lt;b&gt;жирный&lt;/b&gt;');
    expect(html).not.toContain('<b>');
  });

  it('merges a caller className and passes aria-invalid through', () => {
    const html = renderToStaticMarkup(<Textarea aria-invalid className="min-h-40" />);
    expect(html).toMatch(/class="[^"]*min-h-40/);
    expect(html).toMatch(/aria-invalid="true"/);
  });

  it('passes disabled through', () => {
    expect(renderToStaticMarkup(<Textarea disabled />)).toMatch(/\sdisabled(=|[\s>])/);
  });
});
