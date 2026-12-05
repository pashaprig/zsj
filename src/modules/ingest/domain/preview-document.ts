import type { Block, Language } from '@/modules/issues';
import type { Paragraph } from './paragraph';
import { prefillSeoDescription, prefillSeoTitle } from './seo-prefill';
import type { SplitProposal } from './split-proposal';

/** Re-upload match to the earlier, published article this one replaces (it keeps that article's tags and search-engine fields). */
export type PreviewMatch = {
  articleId: string;
  /** The earlier article's title. */
  title: string;
  /** The text differs from the published one: the Admin re-checks it (AC-15, AC-11). */
  textChanged: boolean;
  /** The title, and so the address, changes; the old address will redirect. */
  addressChanged: boolean;
};

export type PreviewArticle = {
  /** Stable handle for corrections; survives edits, joins and splits of its neighbours. */
  ref: string;
  title: string;
  body: Block[];
  tags: string[];
  seoTitle: string;
  seoDescription: string;
  /** Proposed as "not an article" (cover teaser lines); shown so the Admin can exclude it. */
  fragment: boolean;
  excluded: boolean;
  match: PreviewMatch | null;
};

export type PreviewDocument = {
  language: Language;
  paragraphs: Block[];
  articles: PreviewArticle[];
  /** Earlier published articles no new article matches; publishing removes them (AC-15). */
  removed: Array<{ articleId: string; title: string }>;
};

export const refOfIndex = (n: number) => `a${n}`;

export function fromProposal(proposal: SplitProposal, paragraphs: Paragraph[], language: Language): PreviewDocument {
  const blocks = paragraphs.map((p): Block => ({ kind: 'paragraph', text: p.text }));
  const proposed = proposal.kind === 'articles' ? proposal.articles : [];
  const articles = proposed.map((p, i): PreviewArticle => {
    const body = blocks.slice(p.firstBodyParagraph, p.lastParagraph + 1);
    return {
      ref: refOfIndex(i + 1),
      title: p.title,
      body,
      tags: p.rubric ? [p.rubric] : [],
      seoTitle: prefillSeoTitle(p.title, language),
      seoDescription: prefillSeoDescription(body),
      fragment: p.fragment,
      excluded: false,
      match: null,
    };
  });
  return { language, paragraphs: blocks, articles, removed: [] };
}
