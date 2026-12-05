import type { Paragraph } from './paragraph';
import type { ProposedArticle, SplitProposal } from './split-proposal';

// Synthetic paragraph list; indexes are what the proposal points at.
//  0 RUBRIC LABEL | 1 Title Alpha | 2..4 Alpha body | 5 Title Beta | 6..7 Beta body
export function para(text: string): Paragraph {
  return { text, styleId: 'S', styleName: 'S', outlineLevel: null, bold: false, allCaps: false, fontSize: null, inTable: false };
}
export const PARAGRAPHS: Paragraph[] = [
  'РУБРИКА',
  'Title Alpha',
  'Alpha body one.',
  'Alpha body two.',
  'Alpha body three.',
  'Title Beta',
  'Beta body one.',
  'Beta body two.',
].map(para);

const alpha: ProposedArticle = {
  title: 'Title Alpha',
  titleParagraphs: [1],
  firstBodyParagraph: 2,
  lastParagraph: 4,
  rubric: 'РУБРИКА',
  fragment: false,
};
const beta: ProposedArticle = {
  title: 'Title Beta',
  titleParagraphs: [5],
  firstBodyParagraph: 6,
  lastParagraph: 7,
  rubric: null,
  fragment: false,
};
export const PROPOSAL: SplitProposal = { kind: 'articles', articles: [alpha, beta] };
