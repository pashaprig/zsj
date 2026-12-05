import { describe, expect, it } from 'vitest';
import type { PreviewArticle, PreviewDocument } from './preview-document';
import { checkPublish, problemsOf } from './publish-rules';

function article(ref: string, over: Partial<PreviewArticle> = {}): PreviewArticle {
  return {
    ref,
    title: `Title ${ref}`,
    body: [{ kind: 'paragraph', text: 'Some text.' }],
    tags: ['tag'],
    seoTitle: 'A title',
    seoDescription: 'A description.',
    fragment: false,
    excluded: false,
    match: null,
    ...over,
  };
}
const doc = (articles: PreviewArticle[]): PreviewDocument => ({ language: 'ru', paragraphs: [], articles, removed: [] });

describe('problemsOf (AC-13, AC-20)', () => {
  it('is empty for a tagged article with fields in limits, at the boundaries too', () => {
    expect(problemsOf(article('a'))).toEqual([]);
    expect(problemsOf(article('a', { seoTitle: 'x'.repeat(70), seoDescription: 'y'.repeat(160) }))).toEqual([]);
    expect(problemsOf(article('a', { seoTitle: 'x', seoDescription: 'y' }))).toEqual([]);
  });

  it('names no_tag, seo_title and seo_description, in that order', () => {
    expect(problemsOf(article('a', { tags: [] }))).toEqual(['no_tag']);
    expect(problemsOf(article('a', { seoTitle: '' }))).toEqual(['seo_title']);
    expect(problemsOf(article('a', { seoTitle: 'x'.repeat(71) }))).toEqual(['seo_title']);
    expect(problemsOf(article('a', { seoDescription: '' }))).toEqual(['seo_description']);
    expect(problemsOf(article('a', { seoDescription: 'y'.repeat(161) }))).toEqual(['seo_description']);
    expect(problemsOf(article('a', { tags: [], seoTitle: '', seoDescription: '' }))).toEqual([
      'no_tag',
      'seo_title',
      'seo_description',
    ]);
  });
});

describe('checkPublish', () => {
  it('has nothing to report when every article is tagged and within limits', () => {
    expect(checkPublish(doc([article('a'), article('b')]))).toEqual({ untagged: [], seo: [] });
  });

  it('names every untagged article, in reading order (AC-13)', () => {
    const result = checkPublish(doc([article('a', { tags: [] }), article('b'), article('c', { tags: [] })]));
    expect(result.untagged).toEqual([
      { ref: 'a', title: 'Title a' },
      { ref: 'c', title: 'Title c' },
    ]);
    expect(result.seo).toEqual([]);
  });

  it('names every out-of-limit field with its article, title field before description (AC-20)', () => {
    const result = checkPublish(
      doc([
        article('a', { seoTitle: 'x'.repeat(71), seoDescription: '' }),
        article('b'),
        article('c', { seoDescription: 'y'.repeat(161) }),
      ]),
    );
    expect(result.untagged).toEqual([]);
    expect(result.seo).toEqual([
      { ref: 'a', title: 'Title a', field: 'seo_title', rule: 'length' },
      { ref: 'a', title: 'Title a', field: 'seo_description', rule: 'length' },
      { ref: 'c', title: 'Title c', field: 'seo_description', rule: 'length' },
    ]);
  });

  it('does not name an excluded article, tagged or not, in limits or not', () => {
    const result = checkPublish(
      doc([article('a', { excluded: true, tags: [], seoTitle: '', seoDescription: '' }), article('b')]),
    );
    expect(result).toEqual({ untagged: [], seo: [] });
  });
});
