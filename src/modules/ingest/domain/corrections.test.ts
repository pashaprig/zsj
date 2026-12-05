import { describe, expect, it } from 'vitest';
import { ValidationError } from '@/shared/errors';
import { applyCorrection } from './corrections';
import { fromProposal } from './preview-document';
import { PARAGRAPHS, PROPOSAL } from './preview-document.fixtures';
import { prefillSeoTitle } from './seo-prefill';

const base = () => fromProposal(PROPOSAL, PARAGRAPHS, 'ru');
const none = { existingTagNames: [] as string[] };
const refs = () => base().articles.map((a) => a.ref) as [string, string];

describe('join_previous (AC-11)', () => {
  it('merges the article into the previous one: its title becomes a subheading, then its body', () => {
    const doc = base();
    const [a, b] = doc.articles;
    const { doc: out, errors } = applyCorrection(doc, { op: 'join_previous', ref: b!.ref }, none);
    expect(errors).toEqual([]);
    expect(out.articles).toHaveLength(1);
    expect(out.articles[0]!.ref).toBe(a!.ref);
    expect(out.articles[0]!.body).toEqual([
      ...a!.body,
      { kind: 'subheading', text: 'Title Beta' },
      ...b!.body,
    ]);
    expect(out.articles[0]!.tags).toEqual(['РУБРИКА']);
  });

  it('does not change the document it was given', () => {
    const doc = base();
    const snapshot = structuredClone(doc);
    applyCorrection(doc, { op: 'join_previous', ref: doc.articles[1]!.ref }, none);
    expect(doc).toEqual(snapshot);
  });

  it('refuses the first article', () => {
    const doc = base();
    expect(() => applyCorrection(doc, { op: 'join_previous', ref: doc.articles[0]!.ref }, none)).toThrow(ValidationError);
  });
});

describe('split (AC-11)', () => {
  it('cuts the body at the block that starts the new article, which becomes its title', () => {
    const doc = base();
    const [a, b] = doc.articles;
    const { doc: out, errors } = applyCorrection(doc, { op: 'split', ref: a!.ref, atBlock: 1 }, none);
    expect(errors).toEqual([]);
    expect(out.articles).toHaveLength(3);
    const [first, second, third] = out.articles;
    expect(first!.ref).toBe(a!.ref);
    expect(first!.body).toEqual([{ kind: 'paragraph', text: 'Alpha body one.' }]);
    expect(second!.title).toBe('Alpha body two.');
    expect(second!.body).toEqual([{ kind: 'paragraph', text: 'Alpha body three.' }]);
    expect(second!.ref).not.toBe(a!.ref);
    expect(second!.ref).not.toBe(b!.ref);
    expect(third!.ref).toBe(b!.ref);
  });

  it('gives the new article no tags, a prefilled search-engine title, and not excluded / not a fragment', () => {
    const doc = base();
    const { doc: out } = applyCorrection(doc, { op: 'split', ref: doc.articles[0]!.ref, atBlock: 1 }, none);
    const created = out.articles[1]!;
    expect(created.tags).toEqual([]);
    expect(created.seoTitle).toBe(prefillSeoTitle('Alpha body two.', 'ru'));
    expect(created.excluded).toBe(false);
    expect(created.fragment).toBe(false);
    expect(created.match).toBeNull();
  });

  it('refuses block 0 and a block past the end', () => {
    const doc = base();
    const ref = doc.articles[0]!.ref;
    expect(() => applyCorrection(doc, { op: 'split', ref, atBlock: 0 }, none)).toThrow(ValidationError);
    expect(() => applyCorrection(doc, { op: 'split', ref, atBlock: 3 }, none)).toThrow(ValidationError);
  });
});

describe('exclude (AC-11)', () => {
  it('marks the article excluded and keeps it in the list, and false puts it back', () => {
    const doc = base();
    const [, b] = refs();
    const { doc: out } = applyCorrection(doc, { op: 'exclude', ref: b, excluded: true }, none);
    expect(out.articles.map((x) => x.excluded)).toEqual([false, true]);
    const { doc: back } = applyCorrection(out, { op: 'exclude', ref: b, excluded: false }, none);
    expect(back.articles.map((x) => x.excluded)).toEqual([false, false]);
  });
});

describe('edit_title and edit_text (AC-11)', () => {
  it('sets the edited title', () => {
    const doc = base();
    const { doc: out } = applyCorrection(doc, { op: 'edit_title', ref: doc.articles[1]!.ref, title: 'New title' }, none);
    expect(out.articles[1]!.title).toBe('New title');
    expect(out.articles[0]!.title).toBe('Title Alpha');
  });

  it('replaces the body, e.g. dropping a line', () => {
    const doc = base();
    const body = [{ kind: 'paragraph' as const, text: 'Only this.' }];
    const { doc: out, errors } = applyCorrection(doc, { op: 'edit_text', ref: doc.articles[0]!.ref, body }, none);
    expect(errors).toEqual([]);
    expect(out.articles[0]!.body).toEqual(body);
    expect(out.articles[1]!.body).toEqual(doc.articles[1]!.body);
  });

  it('drops an emptied block but keeps the rest', () => {
    const doc = base();
    const body = [
      { kind: 'paragraph' as const, text: 'Kept.' },
      { kind: 'paragraph' as const, text: '' },
    ];
    const { doc: out } = applyCorrection(doc, { op: 'edit_text', ref: doc.articles[0]!.ref, body }, none);
    expect(out.articles[0]!.body).toEqual([{ kind: 'paragraph', text: 'Kept.' }]);
  });

  it('refuses a text that leaves no block', () => {
    const doc = base();
    const ref = doc.articles[0]!.ref;
    expect(() => applyCorrection(doc, { op: 'edit_text', ref, body: [] }, none)).toThrow(ValidationError);
    expect(() =>
      applyCorrection(doc, { op: 'edit_text', ref, body: [{ kind: 'paragraph', text: '' }] }, none),
    ).toThrow(ValidationError);
  });
});

describe('set_tags (AC-13b)', () => {
  it('replaces the tags, so the rubric tag can be removed or replaced', () => {
    const doc = base();
    const ref = doc.articles[0]!.ref;
    const { doc: out, errors } = applyCorrection(doc, { op: 'set_tags', ref, tags: ['Кашель', 'Простуда'] }, none);
    expect(errors).toEqual([]);
    expect(out.articles[0]!.tags).toEqual(['Кашель', 'Простуда']);
    const { doc: cleared } = applyCorrection(out, { op: 'set_tags', ref, tags: [] }, none);
    expect(cleared.articles[0]!.tags).toEqual([]);
  });

  it('merges tags that differ only by case and spaces into the first spelling typed', () => {
    const doc = base();
    const { doc: out } = applyCorrection(
      doc,
      { op: 'set_tags', ref: doc.articles[0]!.ref, tags: ['Cold', 'COLD', '  cold ', 'Flu'] },
      none,
    );
    expect(out.articles[0]!.tags).toEqual(['Cold', 'Flu']);
  });

  it('takes the first saved spelling of a tag that already exists in the language', () => {
    const doc = base();
    const { doc: out, errors } = applyCorrection(
      doc,
      { op: 'set_tags', ref: doc.articles[0]!.ref, tags: ['бронхит', 'БРОНХИТ ', 'Другой'] },
      { existingTagNames: ['Бронхит'] },
    );
    expect(errors).toEqual([]);
    expect(out.articles[0]!.tags).toEqual(['Бронхит', 'Другой']);
  });

  it.each(['№11', '11', '№7–8', '№ 7-8', ' №11 '])('refuses the issue number %j and saves the other tags', (issue) => {
    const doc = base();
    const a = doc.articles[0]!;
    const { doc: out, errors } = applyCorrection(doc, { op: 'set_tags', ref: a.ref, tags: [issue, 'Кашель'] }, none);
    expect(out.articles[0]!.tags).toEqual(['Кашель']);
    expect(errors).toEqual([{ ref: a.ref, title: 'Title Alpha', field: 'tags', rule: 'issue_number', tag: issue }]);
  });
});

describe('set_seo (AC-19, AC-20)', () => {
  const run = (seoTitle: string, seoDescription: string) => {
    const doc = base();
    const a = doc.articles[0]!;
    return { a, ...applyCorrection(doc, { op: 'set_seo', ref: a.ref, seoTitle, seoDescription }, none) };
  };

  it('saves both fields at the limits, with no error', () => {
    const { doc, errors } = run('x'.repeat(70), 'y'.repeat(160));
    expect(errors).toEqual([]);
    expect(doc.articles[0]!.seoTitle).toBe('x'.repeat(70));
    expect(doc.articles[0]!.seoDescription).toBe('y'.repeat(160));
    expect(run('x', 'y').errors).toEqual([]);
  });

  it('reports an empty title and keeps the valid description', () => {
    const { a, doc, errors } = run('', 'Fine description.');
    expect(errors).toEqual([{ ref: a.ref, title: 'Title Alpha', field: 'seo_title', rule: 'length' }]);
    expect(doc.articles[0]!.seoDescription).toBe('Fine description.');
    expect(doc.articles[0]!.seoTitle).toBe(''); // kept as typed so publishing stays blocked
  });

  it('reports a 71-character title and keeps the valid description', () => {
    const { a, doc, errors } = run('x'.repeat(71), 'Fine description.');
    expect(errors).toEqual([{ ref: a.ref, title: 'Title Alpha', field: 'seo_title', rule: 'length' }]);
    expect(doc.articles[0]!.seoTitle).toBe('x'.repeat(71));
    expect(doc.articles[0]!.seoDescription).toBe('Fine description.');
  });

  it('reports a 161-character description and keeps the valid title', () => {
    const { a, doc, errors } = run('Fine title', 'y'.repeat(161));
    expect(errors).toEqual([{ ref: a.ref, title: 'Title Alpha', field: 'seo_description', rule: 'length' }]);
    expect(doc.articles[0]!.seoTitle).toBe('Fine title');
    expect(doc.articles[0]!.seoDescription).toBe('y'.repeat(161));
  });

  it('reports each bad field, title first', () => {
    const { a, errors } = run('', '');
    expect(errors).toEqual([
      { ref: a.ref, title: 'Title Alpha', field: 'seo_title', rule: 'length' },
      { ref: a.ref, title: 'Title Alpha', field: 'seo_description', rule: 'length' },
    ]);
  });
});
