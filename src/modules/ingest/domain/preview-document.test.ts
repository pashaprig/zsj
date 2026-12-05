import { describe, expect, it } from 'vitest';
import { fromProposal } from './preview-document';
import { PARAGRAPHS, PROPOSAL } from './preview-document.fixtures';
import { prefillSeoDescription, prefillSeoTitle } from './seo-prefill';
import type { ProposedArticle } from './split-proposal';
import { para } from './preview-document.fixtures';

describe('fromProposal (AC-11, AC-13b, AC-19)', () => {
  it('builds one article per proposed article, with body blocks cut from the paragraph range', () => {
    const doc = fromProposal(PROPOSAL, PARAGRAPHS, 'ru');
    expect(doc.language).toBe('ru');
    expect(doc.articles).toHaveLength(2);
    const [a, b] = doc.articles;
    expect(a!.title).toBe('Title Alpha');
    expect(a!.body).toEqual([
      { kind: 'paragraph', text: 'Alpha body one.' },
      { kind: 'paragraph', text: 'Alpha body two.' },
      { kind: 'paragraph', text: 'Alpha body three.' },
    ]);
    expect(b!.title).toBe('Title Beta');
    expect(b!.body.map((x) => x.text)).toEqual(['Beta body one.', 'Beta body two.']);
  });

  it('keeps every parsed paragraph as a body block', () => {
    const doc = fromProposal(PROPOSAL, PARAGRAPHS, 'ru');
    expect(doc.paragraphs.map((x) => x.text)).toEqual(PARAGRAPHS.map((p) => p.text));
    expect(doc.paragraphs.every((x) => x.kind === 'paragraph')).toBe(true);
  });

  it('gives each article a distinct, non-empty ref', () => {
    const [a, b] = fromProposal(PROPOSAL, PARAGRAPHS, 'ru').articles;
    expect(a!.ref).not.toBe('');
    expect(b!.ref).not.toBe('');
    expect(a!.ref).not.toBe(b!.ref);
  });

  it('makes the rubric label the first tag as printed, and no tag when there is none (AC-13b)', () => {
    const [a, b] = fromProposal(PROPOSAL, PARAGRAPHS, 'ru').articles;
    expect(a!.tags).toEqual(['РУБРИКА']);
    expect(b!.tags).toEqual([]);
  });

  it('prefills the search-engine fields from the title and body (AC-19)', () => {
    const [a] = fromProposal(PROPOSAL, PARAGRAPHS, 'ru').articles;
    expect(a!.seoTitle).toBe(prefillSeoTitle('Title Alpha', 'ru'));
    expect(a!.seoTitle).toBe('Title Alpha — ЗОЖ');
    expect(a!.seoDescription).toBe(prefillSeoDescription(a!.body));
    const [uk] = fromProposal(PROPOSAL, PARAGRAPHS, 'uk').articles;
    expect(uk!.seoTitle).toBe('Title Alpha — ЗСЖ');
  });

  it('starts with nothing excluded and no match; a fragment is flagged but still shown', () => {
    const paragraphs = ['Teaser line.', 'Teaser two.', 'Title Gamma', 'Gamma body.'].map(para);
    const fragment: ProposedArticle = {
      title: 'Teaser line.',
      titleParagraphs: [0],
      firstBodyParagraph: 1,
      lastParagraph: 1,
      rubric: null,
      fragment: true,
    };
    const gamma: ProposedArticle = {
      title: 'Title Gamma',
      titleParagraphs: [2],
      firstBodyParagraph: 3,
      lastParagraph: 3,
      rubric: null,
      fragment: false,
    };
    const doc = fromProposal({ kind: 'articles', articles: [fragment, gamma] }, paragraphs, 'uk');
    expect(doc.articles.map((x) => x.fragment)).toEqual([true, false]);
    expect(doc.articles.every((x) => x.excluded === false && x.match === null)).toBe(true);
  });
});
