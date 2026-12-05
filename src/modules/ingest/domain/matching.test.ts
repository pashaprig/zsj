import { describe, expect, it } from 'vitest';
import type { Block } from '@/modules/issues';
import { applyCorrection } from './corrections';
import { matchToPublished, replacementCounts, setMatch, type PublishedArticle } from './matching';
import { fromProposal, type PreviewArticle, type PreviewDocument } from './preview-document';
import { PARAGRAPHS, PROPOSAL } from './preview-document.fixtures';

// Position convention: published `position` is 1-based paper order; a new article's place is its 1-based index in
// `doc.articles` (excluded ones still take a place).
const text = (s: string): Block[] => [{ kind: 'paragraph', text: s }];

const art = (ref: string, title: string, body = `${title} text.`, extra: Partial<PreviewArticle> = {}): PreviewArticle => ({
  ref,
  title,
  body: text(body),
  tags: [],
  seoTitle: `new seo ${title}`,
  seoDescription: `new description ${title}`,
  fragment: false,
  excluded: false,
  match: null,
  ...extra,
});
const docOf = (...articles: PreviewArticle[]): PreviewDocument => ({ language: 'ru', paragraphs: [], articles, removed: [] });

const pub = (id: string, position: number, title: string, body = `${title} text.`): PublishedArticle => ({
  id,
  position,
  title,
  slug: title.toLowerCase().replace(/\s+/g, '-'),
  body: text(body),
  tags: [`tag of ${id}`, 'Shared'],
  seoTitle: `old seo ${title}`,
  seoDescription: `old description ${title}`,
});

describe('PreviewDocument.removed', () => {
  it('starts empty on a fresh preview', () => {
    expect(fromProposal(PROPOSAL, PARAGRAPHS, 'ru').removed).toEqual([]);
  });
});

describe('matchToPublished: by title, then by place (AC-15)', () => {
  it('matches by the same title even when the place differs, and keeps the earlier tags and search-engine fields', () => {
    const published = [pub('p1', 1, 'Title Beta'), pub('p2', 2, 'Title Alpha')];
    const doc = docOf(art('a1', 'Title Alpha'), art('a2', 'Title Beta'));
    const out = matchToPublished(doc, published);
    const [a1, a2] = out.articles;
    expect(a1!.match).toEqual({ articleId: 'p2', title: 'Title Alpha', textChanged: false, addressChanged: false });
    expect(a2!.match).toEqual({ articleId: 'p1', title: 'Title Beta', textChanged: false, addressChanged: false });
    expect(a1!.tags).toEqual(['tag of p2', 'Shared']);
    expect(a1!.seoTitle).toBe('old seo Title Alpha');
    expect(a1!.seoDescription).toBe('old description Title Alpha');
    expect(a1!.title).toBe('Title Alpha');
    expect(a1!.body).toEqual(text('Title Alpha text.'));
    expect(out.removed).toEqual([]);
  });

  it('compares titles by tag key: case and spacing are ignored', () => {
    const out = matchToPublished(docOf(art('a1', '  TITLE   alpha ')), [pub('p1', 1, 'Other'), pub('p2', 2, 'Title Alpha')]);
    expect(out.articles[0]!.match?.articleId).toBe('p2');
  });

  it('matches by place when no title matches, marking the changed address but not the identical text', () => {
    const published = [pub('p1', 1, 'Old Delta', 'Same words.')];
    const out = matchToPublished(docOf(art('a1', 'New Gamma', 'Same words.')), published);
    expect(out.articles[0]!.match).toEqual({ articleId: 'p1', title: 'Old Delta', textChanged: false, addressChanged: true });
    expect(out.articles[0]!.title).toBe('New Gamma');
    expect(out.articles[0]!.tags).toEqual(['tag of p1', 'Shared']);
    expect(out.articles[0]!.seoTitle).toBe('old seo Old Delta');
  });

  it('marks a changed text under the same title, with the address unchanged', () => {
    const out = matchToPublished(docOf(art('a1', 'Title Alpha', 'Fixed typo.')), [pub('p1', 1, 'Title Alpha', 'Typo here.')]);
    expect(out.articles[0]!.match).toEqual({ articleId: 'p1', title: 'Title Alpha', textChanged: true, addressChanged: false });
    expect(out.articles[0]!.body).toEqual(text('Fixed typo.'));
  });

  it('takes the nearest place among several published articles with the same title', () => {
    const published = [pub('p3', 3, 'Bronchitis'), pub('p1', 1, 'Bronchitis'), pub('p2', 2, 'Middle')];
    const doc = docOf(art('a1', 'Bronchitis'), art('a2', 'Middle'), art('a3', 'Bronchitis'));
    const out = matchToPublished(doc, published);
    expect(out.articles.map((a) => a.match?.articleId)).toEqual(['p1', 'p2', 'p3']);
  });

  it('gives one earlier article to one new article only', () => {
    const published = [pub('p1', 1, 'Bronchitis'), pub('p3', 3, 'Bronchitis')];
    const out = matchToPublished(docOf(art('a1', 'Bronchitis'), art('a2', 'Bronchitis')), published);
    expect(out.articles.map((a) => a.match?.articleId)).toEqual(['p1', 'p3']);
  });

  it('puts earlier articles with no match on the removal list, in paper order', () => {
    const published = [pub('p3', 3, 'Third'), pub('p1', 1, 'First'), pub('p2', 2, 'Second')];
    const out = matchToPublished(docOf(art('a1', 'First')), published);
    expect(out.articles[0]!.match?.articleId).toBe('p1');
    expect(out.removed).toEqual([
      { articleId: 'p2', title: 'Second' },
      { articleId: 'p3', title: 'Third' },
    ]);
  });

  it('leaves an article with neither a title nor a place match as new, with its own tags and fields', () => {
    const out = matchToPublished(docOf(art('a1', 'Alpha'), art('a2', 'Brand New', 'x', { tags: ['Mine'] })), [pub('p1', 1, 'Alpha')]);
    expect(out.articles[1]!.match).toBeNull();
    expect(out.articles[1]!.tags).toEqual(['Mine']);
    expect(out.articles[1]!.seoTitle).toBe('new seo Brand New');
  });

  it('gives an excluded article no match; its earlier article is removed', () => {
    const out = matchToPublished(docOf(art('a1', 'First'), art('a2', 'Second', 'x', { excluded: true })), [
      pub('p1', 1, 'First'),
      pub('p2', 2, 'Second'),
    ]);
    expect(out.articles[1]!.match).toBeNull();
    expect(out.removed).toEqual([{ articleId: 'p2', title: 'Second' }]);
  });

  it('does not change the document it was given', () => {
    const doc = docOf(art('a1', 'First'));
    const snapshot = structuredClone(doc);
    matchToPublished(doc, [pub('p1', 1, 'First')]);
    expect(doc).toEqual(snapshot);
  });
});

describe('setMatch (AC-15, flow 7)', () => {
  const published = [pub('p1', 1, 'Alpha'), pub('p2', 2, 'Beta'), pub('p3', 3, 'Gamma')];
  const matched = () => matchToPublished(docOf(art('a1', 'Alpha'), art('a2', 'Beta')), published); // p3 is removed

  it('refuses an earlier article another new article already holds, naming the holder', () => {
    const doc = matched();
    const result = setMatch(doc, 'a1', 'p2', published);
    expect(result).toEqual({ conflict: 'match_taken', heldBy: { ref: 'a2', title: 'Beta' } });
  });

  it('moves a match to a free earlier article: takes its tags and fields, recomputes the marks, frees the old one', () => {
    const doc = matched();
    const result = setMatch(doc, 'a1', 'p3', published);
    if ('conflict' in result) throw new Error('unexpected conflict');
    const a1 = result.articles[0]!;
    expect(a1.match).toEqual({ articleId: 'p3', title: 'Gamma', textChanged: true, addressChanged: true });
    expect(a1.tags).toEqual(['tag of p3', 'Shared']);
    expect(a1.seoTitle).toBe('old seo Gamma');
    expect(a1.title).toBe('Alpha');
    expect(result.removed).toEqual([{ articleId: 'p1', title: 'Alpha' }]);
  });

  it('turns an article into a new one with null; its earlier article joins the removal list', () => {
    const doc = matched();
    const result = setMatch(doc, 'a2', null, published);
    if ('conflict' in result) throw new Error('unexpected conflict');
    expect(result.articles[1]!.match).toBeNull();
    expect(result.removed).toEqual([
      { articleId: 'p2', title: 'Beta' },
      { articleId: 'p3', title: 'Gamma' },
    ]);
  });

  it('matching an unmatched new article to a removed earlier one takes it off the removal list', () => {
    const doc = matchToPublished(docOf(art('a1', 'Alpha'), art('a2', 'Brand New')), [pub('p1', 1, 'Alpha'), pub('p9', 5, 'Elsewhere')]);
    expect(doc.removed).toEqual([{ articleId: 'p9', title: 'Elsewhere' }]);
    const result = setMatch(doc, 'a2', 'p9', [pub('p1', 1, 'Alpha'), pub('p9', 5, 'Elsewhere')]);
    if ('conflict' in result) throw new Error('unexpected conflict');
    expect(result.articles[1]!.match?.articleId).toBe('p9');
    expect(result.removed).toEqual([]);
  });

  it('does not change the document it was given', () => {
    const doc = matched();
    const snapshot = structuredClone(doc);
    setMatch(doc, 'a1', 'p3', published);
    setMatch(doc, 'a1', 'p2', published);
    expect(doc).toEqual(snapshot);
  });

  it('is reachable through the set_match correction, with the published articles in the context', () => {
    const doc = matched();
    const context = { existingTagNames: [] as string[], published };
    const ok = applyCorrection(doc, { op: 'set_match', ref: 'a1', articleId: 'p3' }, context);
    expect(ok.errors).toEqual([]);
    expect(ok.doc.articles[0]!.match?.articleId).toBe('p3');
    const taken = applyCorrection(doc, { op: 'set_match', ref: 'a1', articleId: 'p2' }, context);
    expect(taken.conflict).toEqual({ reason: 'match_taken', heldBy: { ref: 'a2', title: 'Beta' } });
    expect(taken.doc).toEqual(doc);
  });
});

describe('replacementCounts: 78 published, 79 new (AC-15)', () => {
  const published = Array.from({ length: 78 }, (_, i) => pub(`p${i + 1}`, i + 1, `Article ${i + 1}`));
  const newTitles = (rename: number[] = []) =>
    Array.from({ length: 79 }, (_, i) => (rename.includes(i + 1) ? `Renamed ${i + 1}` : `Article ${i + 1}`));
  const docWith = (titles: string[]) => docOf(...titles.map((t, i) => art(`a${i + 1}`, t, `${t} text.`)));

  it('replaces all 78, removes none, changes no address when every title is kept and one article is added at the end', () => {
    const out = matchToPublished(docWith(newTitles()), published);
    expect(out.articles.filter((a) => a.match === null).map((a) => a.ref)).toEqual(['a79']);
    expect(replacementCounts(out)).toEqual({ replaces: 78, removed: 0, addressesChanged: 0 });
  });

  it('counts the articles whose title, and so address, changes', () => {
    const out = matchToPublished(docWith(newTitles([10, 20])), published);
    expect(replacementCounts(out)).toEqual({ replaces: 78, removed: 0, addressesChanged: 2 });
  });

  it('counts the removed ones as part of the replaced published articles', () => {
    const out = matchToPublished(docWith(newTitles().slice(0, 77)), published);
    expect(out.removed).toEqual([{ articleId: 'p78', title: 'Article 78' }]);
    expect(replacementCounts(out)).toEqual({ replaces: 78, removed: 1, addressesChanged: 0 });
  });

  it('does not count an excluded article', () => {
    const titles = newTitles();
    const doc = docWith(titles);
    const excluded = { ...doc, articles: doc.articles.map((a) => (a.ref === 'a79' ? { ...a, excluded: true } : a)) };
    expect(replacementCounts(matchToPublished(excluded, published))).toEqual({ replaces: 78, removed: 0, addressesChanged: 0 });
  });
});

describe('corrections on a re-upload keep the match marks and the removal list true (AC-15, review F1)', () => {
  const published = [pub('p1', 1, 'Title Alpha'), pub('p2', 2, 'Title Beta'), pub('p3', 3, 'Title Gamma')];
  const ctx = { existingTagNames: [] as string[], published };
  const matched = () =>
    matchToPublished(docOf(art('a1', 'Title Alpha'), art('a2', 'Title Beta'), art('a3', 'Title Gamma')), published);

  it('excluding a matched article drops its match and puts its earlier article on the removal list', () => {
    const { doc } = applyCorrection(matched(), { op: 'exclude', ref: 'a2', excluded: true }, ctx);
    expect(doc.articles[1]!.match).toBeNull();
    expect(doc.removed).toEqual([{ articleId: 'p2', title: 'Title Beta' }]);
    expect(replacementCounts(doc)).toEqual({ replaces: 3, removed: 1, addressesChanged: 0 });
  });

  it('frees the earlier article of an excluded one for another new article', () => {
    const { doc: excluded } = applyCorrection(matched(), { op: 'exclude', ref: 'a2', excluded: true }, ctx);
    const out = applyCorrection(excluded, { op: 'set_match', ref: 'a3', articleId: 'p2' }, ctx);
    expect(out.conflict).toBeUndefined();
    expect(out.doc.articles[2]!.match?.articleId).toBe('p2');
    expect(out.doc.removed).toEqual([{ articleId: 'p3', title: 'Title Gamma' }]);
  });

  it('joining a matched article into the previous one removes its earlier article and marks the changed text', () => {
    const { doc } = applyCorrection(matched(), { op: 'join_previous', ref: 'a2' }, ctx);
    expect(doc.articles.map((a) => a.match?.articleId)).toEqual(['p1', 'p3']);
    expect(doc.articles[0]!.match!.textChanged).toBe(true);
    expect(doc.removed).toEqual([{ articleId: 'p2', title: 'Title Beta' }]);
    expect(replacementCounts(doc).removed).toBe(1);
  });

  it('splitting a matched article keeps the match on the first part with the text marked changed', () => {
    const long = docOf(
      art('a1', 'Title Alpha', '', {
        body: [
          { kind: 'paragraph', text: 'Title Alpha text.' },
          { kind: 'paragraph', text: 'New title' },
          { kind: 'paragraph', text: 'New body.' },
        ],
      }),
    );
    const doc0 = matchToPublished(long, [published[0]!]);
    expect(doc0.articles[0]!.match!.textChanged).toBe(true);
    const { doc } = applyCorrection(doc0, { op: 'split', ref: 'a1', atBlock: 1 }, { ...ctx, published: [published[0]!] });
    expect(doc.articles[0]!.match).toMatchObject({ articleId: 'p1', textChanged: false });
    expect(doc.articles[1]!.match).toBeNull();
  });

  it('editing the title recomputes the changed address; editing it back clears it', () => {
    const renamed = applyCorrection(matched(), { op: 'edit_title', ref: 'a1', title: 'Another title' }, ctx).doc;
    expect(renamed.articles[0]!.match).toMatchObject({ articleId: 'p1', addressChanged: true });
    expect(replacementCounts(renamed).addressesChanged).toBe(1);
    const back = applyCorrection(renamed, { op: 'edit_title', ref: 'a1', title: 'Title Alpha' }, ctx).doc;
    expect(back.articles[0]!.match!.addressChanged).toBe(false);
  });

  it('editing the text recomputes the text mark', () => {
    const edited = applyCorrection(matched(), { op: 'edit_text', ref: 'a1', body: text('Other words.') }, ctx).doc;
    expect(edited.articles[0]!.match!.textChanged).toBe(true);
    const back = applyCorrection(edited, { op: 'edit_text', ref: 'a1', body: text('Title Alpha text.') }, ctx).doc;
    expect(back.articles[0]!.match!.textChanged).toBe(false);
  });

  it('keeps the tags and search-engine fields the Admin set on a matched article', () => {
    const tagged = applyCorrection(matched(), { op: 'set_tags', ref: 'a1', tags: ['Mine'] }, ctx).doc;
    const out = applyCorrection(tagged, { op: 'edit_text', ref: 'a1', body: text('Other words.') }, ctx).doc;
    expect(out.articles[0]!.tags).toEqual(['Mine']);
    expect(out.articles[0]!.seoTitle).toBe('old seo Title Alpha');
  });
});
