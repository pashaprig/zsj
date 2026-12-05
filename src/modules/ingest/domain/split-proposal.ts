import type { Paragraph } from './paragraph';

/** An article the site proposes to cut out of a variant. Paragraph numbers index the list `proposeSplit` was given. */
export type ProposedArticle = {
  title: string;
  /** One paragraph, or several when the title is printed over more than one. */
  titleParagraphs: number[];
  /** First paragraph after the title. A one-paragraph fragment has no title/body distinction: it is its own first body paragraph. */
  firstBodyParagraph: number;
  /** Last paragraph of the article; the next article (or its rubric label) starts right after it. */
  lastParagraph: number;
  /** The label printed above the title (it becomes the article's first tag), if any. */
  rubric: string | null;
  /** Not an article (cover teaser lines): proposed so the Admin can see it and exclude it. */
  fragment: boolean;
};

export type SplitProposal = { kind: 'articles'; articles: ProposedArticle[] } | { kind: 'no_titles' };

const TITLE_SCORE = 3; // a paragraph at or above this scores as a title
const MAX_TITLE_LENGTH = 120; // characters; longer paragraphs are body text whatever their formatting
const SHORT_STYLE_LENGTH = 100; // a style whose median paragraph is this short is a "short" style
const MAX_TITLE_PARAGRAPHS = 3; // a title printed over more lines than this is not a title

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

/** Typed in capitals without the Word "all caps" switch (it shows the same on paper). */
const isTypedInCapitals = (text: string) =>
  (text.match(/\p{L}/gu)?.length ?? 0) >= 2 && text === text.toUpperCase() && text !== text.toLowerCase();

/** Styles whose paragraphs are short across the whole file stand out from the long body text. */
function shortStyles(paragraphs: Paragraph[]): Set<string> {
  const lengths = new Map<string, number[]>();
  for (const p of paragraphs) lengths.set(p.styleId, [...(lengths.get(p.styleId) ?? []), p.text.length]);
  const short = new Set<string>();
  for (const [styleId, list] of lengths) if (median(list) <= SHORT_STYLE_LENGTH) short.add(styleId);
  return short;
}

function titleScore(p: Paragraph, styleIsShort: boolean): number {
  if (p.text.length > MAX_TITLE_LENGTH) return 0;
  let score = 0;
  if (p.outlineLevel !== null && p.outlineLevel <= 3) score += 3; // a Word heading
  if (p.allCaps || isTypedInCapitals(p.text)) score += 2;
  if (p.bold) score += 1;
  if (styleIsShort) score += 1;
  return score;
}

/** A run of adjacent title-scoring paragraphs of one style: a title (or a rubric label) of one or more lines. */
type Run = { styleId: string; paragraphs: number[] };

function titleRuns(paragraphs: Paragraph[]): Run[] {
  const short = shortStyles(paragraphs);
  const runs: Run[] = [];
  let previous = -2;
  paragraphs.forEach((p, index) => {
    if (titleScore(p, short.has(p.styleId)) < TITLE_SCORE) return;
    const last = runs[runs.length - 1];
    if (last && previous === index - 1 && last.styleId === p.styleId && last.paragraphs.length < MAX_TITLE_PARAGRAPHS) {
      last.paragraphs.push(index); // the title continues into the next paragraph
    } else runs.push({ styleId: p.styleId, paragraphs: [index] });
    previous = index;
  });
  return runs;
}

const textOf = (paragraphs: Paragraph[], run: Run) => run.paragraphs.map((i) => paragraphs[i]!.text).join(' ');
const isAdjacent = (before: Run, after: Run) =>
  before.paragraphs[before.paragraphs.length - 1]! + 1 === after.paragraphs[0]!;

type Start = { first: number; title: Run; rubric: Run | null };

/** Where each article starts: a title run, with the run right above it (of another style) read as its rubric label. */
function articleStarts(paragraphs: Paragraph[]): Start[] {
  const runs = titleRuns(paragraphs);
  const starts: Start[] = [];
  runs.forEach((title, i) => {
    const next = runs[i + 1];
    if (next && isAdjacent(title, next)) return; // a label above the title that follows
    const above = runs[i - 1];
    const rubric = above && isAdjacent(above, title) ? above : null;
    starts.push({ first: (rubric ?? title).paragraphs[0]!, title, rubric });
  });
  return starts;
}

export function proposeSplit(paragraphs: Paragraph[]): SplitProposal {
  const starts = articleStarts(paragraphs);
  const articles: ProposedArticle[] = [];
  let lead = -1; // where the first article starts, rubric label included

  starts.forEach((start, i) => {
    const firstBodyParagraph = start.title.paragraphs[start.title.paragraphs.length - 1]! + 1;
    const lastParagraph = (starts[i + 1]?.first ?? paragraphs.length) - 1;
    if (firstBodyParagraph > lastParagraph) return; // a title with nothing under it is not an article
    if (lead < 0) lead = start.first;
    articles.push({
      title: textOf(paragraphs, start.title),
      titleParagraphs: start.title.paragraphs,
      firstBodyParagraph,
      lastParagraph,
      rubric: start.rubric ? textOf(paragraphs, start.rubric) : null,
      fragment: false,
    });
  });

  if (articles.length === 0) return { kind: 'no_titles' };

  // Everything above the first article (cover teaser lines) is one fragment the Admin can exclude.
  if (lead > 0) {
    articles.unshift({
      title: paragraphs[0]!.text,
      titleParagraphs: [0],
      firstBodyParagraph: Math.min(1, lead - 1),
      lastParagraph: lead - 1,
      rubric: null,
      fragment: true,
    });
  }
  return { kind: 'articles', articles };
}
