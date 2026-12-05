import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CorrectResult } from '@/modules/ingest/server';

/**
 * TagInput (T22; AC-13b, screens.md §New components). No DOM is available in this suite, so the behaviour that
 * needs typing is expected as pure exports of tag-input.tsx and the static markup is checked for the rest:
 *
 *  - `TagInput({ variantId, version, issueKey, lang, articleRef, tags })` (client): one chip per tag with a
 *    remove button whose aria-label names the tag, and a text field (type="text") for typing.
 *    It saves at once through `correctPreview` with op `set_tags`, and asks `suggestTags(variantId, text)` after a pause.
 *  - `addTag(current, typed, suggestions)`: what Enter / a tap on a suggestion produces.
 *  - `removeTag(current, tag)`.
 *  - `issueNumberRefusal(result)`: the refused tag («№11») of an `issue_number` validation error, else null.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('../actions', () => ({ correctPreview: async () => undefined, suggestTags: async () => [] }));

import { TagInput, addTag, issueNumberRefusal, removeTag } from './tag-input';

const VARIANT = '0193a3c0-0000-7000-8000-00000000000b';

const render = (tags: string[]) =>
  renderToStaticMarkup(
    <TagInput variantId={VARIANT} version="v1" issueKey="2026-11" lang="ru" articleRef="r2" tags={tags} />,
  );

describe('TagInput markup (AC-13b)', () => {
  it('a chip with a remove button per tag, in the saved spelling', () => {
    const html = render(['Бронхит', 'Кашель']);
    expect(html).toContain('Бронхит');
    expect(html).toContain('Кашель');
    expect(html.match(/<button[^>]*aria-label="[^"]*Бронхит[^"]*"/g)).toHaveLength(1);
    expect(html.match(/<button[^>]*aria-label="[^"]*Кашель[^"]*"/g)).toHaveLength(1);
  });

  it('a text field to type in, even with no tags', () => {
    expect(render([])).toMatch(/<input[^>]*type="text"/);
    expect(render([])).not.toMatch(/<button[^>]*aria-label/);
  });

  it('a tag containing markup is shown as text', () => {
    const html = render(['<i>x</i>']);
    expect(html).toContain('&lt;i&gt;x&lt;/i&gt;');
    expect(html).not.toContain('<i>x');
  });
});

describe('addTag — Enter or a tap', () => {
  it('typing «бронхит» when the suggestion «Бронхит» exists adds «Бронхит»', () => {
    expect(addTag(['Кашель'], 'бронхит', ['Бронхит'])).toEqual(['Кашель', 'Бронхит']);
  });

  it('tapping a suggestion adds it as listed', () => {
    expect(addTag([], 'Кашель у детей', ['Кашель', 'Кашель у детей'])).toEqual(['Кашель у детей']);
  });

  it('a new tag is added as typed, trimmed', () => {
    expect(addTag(['Кашель'], '  Сон ', [])).toEqual(['Кашель', 'Сон']);
  });

  it('a tag already there (any case) or an empty text changes nothing', () => {
    expect(addTag(['Бронхит'], ' БРОНХИТ ', ['Бронхит'])).toEqual(['Бронхит']);
    expect(addTag(['Бронхит'], '   ', [])).toEqual(['Бронхит']);
  });
});

describe('removeTag', () => {
  it('removes that chip only', () => {
    expect(removeTag(['Бронхит', 'Кашель'], 'Бронхит')).toEqual(['Кашель']);
  });
});

describe('issueNumberRefusal (AC-13b)', () => {
  const refused: CorrectResult = {
    ok: false,
    code: 'validation_error',
    version: 'v2',
    errors: [{ ref: 'r2', title: 'Т', field: 'tags', rule: 'issue_number', tag: '№11' }],
  };

  it('names the refused tag', () => {
    expect(issueNumberRefusal(refused)).toBe('№11');
  });

  it('is null for a saved result, a seo error and a conflict', () => {
    expect(issueNumberRefusal({ ok: true, version: 'v2' })).toBeNull();
    expect(
      issueNumberRefusal({
        ok: false,
        code: 'validation_error',
        version: 'v2',
        errors: [{ ref: 'r2', title: 'Т', field: 'seo_title', rule: 'length' }],
      }),
    ).toBeNull();
    expect(issueNumberRefusal({ ok: false, code: 'conflict', reason: 'preview_changed' })).toBeNull();
  });
});
