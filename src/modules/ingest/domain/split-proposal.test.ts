import { describe, expect, it } from 'vitest';
import type { Paragraph } from './paragraph';
import { proposeSplit, type ProposedArticle } from './split-proposal';

// Synthetic paragraph lists only: no real text. Style ids are opaque on purpose (the real file's are too).
const BODY = 'B1'; // long, plain
const SIGN = 'B2'; // short, bold: author and place lines closing a letter
const TITLE = 'A1'; // short, bold, caps: article title
const RUBRIC = 'A2'; // short, bold, caps: rubric label above a title
const TEASER = 'C1'; // bold, not caps: cover teaser lines
const POEM = 'P1'; // very short plain lines

function para(text: string, styleId: string, over: Partial<Paragraph> = {}): Paragraph {
  return {
    text,
    styleId,
    styleName: styleId,
    outlineLevel: null,
    bold: false,
    allCaps: false,
    fontSize: 14,
    inTable: false,
    ...over,
  };
}

const bodyText = (label: string) =>
  `Это длинный абзац основного текста статьи «${label}», в котором несколько предложений. ` +
  'Он нужен, чтобы основной стиль был длинным и обычным на фоне коротких заголовков. Ещё одно предложение для объёма.';

/** Builds a paragraph list; every `add*` returns the index of the paragraph it appended. */
function builder() {
  const ps: Paragraph[] = [];
  const add = (p: Paragraph) => ps.push(p) - 1;
  return {
    ps,
    title: (text: string) => add(para(text, TITLE, { bold: true, allCaps: true })),
    rubric: (text: string) => add(para(text, RUBRIC, { bold: true, allCaps: true })),
    teaser: (text: string) => add(para(text, TEASER, { bold: true })),
    body: (label: string) => add(para(bodyText(label), BODY)),
    shortBody: (text: string) => add(para(text, BODY)),
    sign: (text: string) => add(para(text, SIGN, { bold: true })),
    poem: (text: string) => add(para(text, POEM)),
  };
}

function articlesOf(ps: Paragraph[]): ProposedArticle[] {
  const result = proposeSplit(ps);
  if (result.kind !== 'articles') throw new Error(`expected articles, got ${result.kind}`);
  return result.articles;
}

describe('proposeSplit: titles and bodies (AC-12 precondition)', () => {
  it('cuts the variant into articles in paper order, a signature line is not a title', () => {
    const d = builder();
    const t1 = d.title('Первая статья');
    const b1 = d.body('первая');
    d.body('первая');
    d.sign('Автор Один,');
    const s1 = d.sign('г. Город');
    const t2 = d.title('Вторая статья');
    const b2 = d.body('вторая');
    const s2 = d.sign('Автор Два, г. Город');
    const t3 = d.title('Третья статья');
    const b3 = d.body('третья');
    const last = d.body('третья');

    const articles = articlesOf(d.ps);

    expect(articles.map((a) => a.title)).toEqual(['Первая статья', 'Вторая статья', 'Третья статья']);
    expect(articles[0]).toEqual({
      title: 'Первая статья',
      titleParagraphs: [t1],
      firstBodyParagraph: b1,
      lastParagraph: s1,
      rubric: null,
      fragment: false,
    });
    expect(articles[1]).toMatchObject({ titleParagraphs: [t2], firstBodyParagraph: b2, lastParagraph: s2 });
    expect(articles[2]).toMatchObject({ titleParagraphs: [t3], firstBodyParagraph: b3, lastParagraph: last });
    expect(last).toBe(d.ps.length - 1);
  });

  it('keeps the articles ascending and non-overlapping', () => {
    const d = builder();
    for (const name of ['Один', 'Два', 'Три', 'Четыре']) {
      d.title(name);
      d.body(name);
      d.body(name);
      d.sign('Автор,');
    }
    const articles = articlesOf(d.ps);

    expect(articles).toHaveLength(4);
    articles.forEach((a, i) => {
      expect(a.titleParagraphs[0]).toBeLessThan(a.firstBodyParagraph);
      expect(a.firstBodyParagraph).toBeLessThanOrEqual(a.lastParagraph);
      if (i > 0) expect(a.titleParagraphs[0]).toBeGreaterThan(articles[i - 1]!.lastParagraph);
    });
    expect(articles[3]!.lastParagraph).toBe(d.ps.length - 1);
  });
});

describe('proposeSplit: a title printed over two paragraphs', () => {
  it('joins the two paragraphs into one article title with a space', () => {
    const d = builder();
    d.title('Одиночный заголовок');
    d.body('одиночный');
    d.sign('Автор,');
    const first = d.title('Первая часть заголовка');
    const second = d.title('вторая часть заголовка');
    const body = d.body('составной');
    d.sign('Автор,');
    d.title('Ещё один одиночный');
    d.body('ещё один');

    const articles = articlesOf(d.ps);

    expect(articles).toHaveLength(3);
    expect(articles[1]).toMatchObject({
      title: 'Первая часть заголовка вторая часть заголовка',
      titleParagraphs: [first, second],
      firstBodyParagraph: body,
    });
  });
});

describe('proposeSplit: rubric label above a title (AC-13b)', () => {
  it('reads the label as the next article\'s rubric, not as a title', () => {
    const d = builder();
    d.title('Без рубрики');
    d.body('без рубрики');
    d.sign('Автор,');
    const r1 = d.rubric('БРОНХИТ');
    const t1 = d.title('Про мешочек с картошкой');
    const b1 = d.body('картошка');
    d.sign('Автор,');
    const r2 = d.rubric('ожог, аллергия');
    const t2 = d.title('Простые средства');
    d.body('средства');
    const r3 = d.rubric('АКНЕ');
    d.title('Угри боятся мыла');
    d.body('угри');

    const articles = articlesOf(d.ps);

    expect(articles.map((a) => a.title)).toEqual([
      'Без рубрики',
      'Про мешочек с картошкой',
      'Простые средства',
      'Угри боятся мыла',
    ]);
    expect(articles.map((a) => a.rubric)).toEqual([null, 'БРОНХИТ', 'ожог, аллергия', 'АКНЕ']);
    expect(articles[1]).toMatchObject({ titleParagraphs: [t1], firstBodyParagraph: b1 });
    expect(articles[2]).toMatchObject({ titleParagraphs: [t2] });
    // the label line belongs to the article it heads, so the previous article ends just above it
    expect(articles[0]!.lastParagraph).toBe(r1 - 1);
    expect(articles[1]!.lastParagraph).toBe(r2 - 1);
    expect(articles[2]!.lastParagraph).toBe(r3 - 1);
  });
});

describe('proposeSplit: cover teaser lines', () => {
  it('proposes the lines before the first article as fragments the Admin can exclude', () => {
    const d = builder();
    const teasers = [
      d.teaser('Из архива «Газеты». Первая тема. Вторая тема'),
      d.teaser('Зелёная аптека: – одно растение;– другое растение'),
      d.teaser('Деликатная тема. Название болезни. Подзаголовок'),
      d.teaser('Самодиагностика. Не грозит ли вам болезнь?'),
    ];
    d.title('Первая статья');
    d.body('первая');
    d.sign('Автор,');
    d.title('Вторая статья');
    d.body('вторая');

    const articles = articlesOf(d.ps);

    expect(articles.filter((a) => !a.fragment).map((a) => a.title)).toEqual(['Первая статья', 'Вторая статья']);
    const fragments = articles.filter((a) => a.fragment);
    expect(fragments.length).toBeGreaterThan(0);
    for (const index of teasers) {
      const covering = fragments.filter((a) => a.titleParagraphs[0]! <= index && index <= a.lastParagraph);
      expect(covering, `teaser paragraph ${index} is covered by a fragment`).toHaveLength(1);
    }
    // fragments come first, in paper order, ahead of every real article
    const firstReal = articles.findIndex((a) => !a.fragment);
    expect(articles.slice(0, firstReal).every((a) => a.fragment)).toBe(true);
  });
});

describe('proposeSplit: short letters and poems between long articles', () => {
  it('gives a short letter its own article and keeps poem lines inside theirs', () => {
    const d = builder();
    d.title('Длинная статья');
    d.body('длинная');
    d.body('длинная');
    d.body('длинная');
    d.sign('Автор,');
    const letter = d.title('Короткое письмо');
    const letterBody = d.shortBody('Одна короткая фраза письма.');
    const letterEnd = d.sign('Автор, г. Город');
    const poem = d.title('Стихи читателя');
    const poemFirst = d.poem('Первая строка');
    d.poem('вторая строка,');
    d.poem('третья строка');
    d.poem('четвёртая строка,');
    d.poem('пятая строка');
    d.poem('шестая строка.');
    const poemEnd = d.sign('Автор, г. Город');
    d.title('Следующая длинная');
    d.body('следующая');

    const articles = articlesOf(d.ps);

    expect(articles.map((a) => a.title)).toEqual([
      'Длинная статья',
      'Короткое письмо',
      'Стихи читателя',
      'Следующая длинная',
    ]);
    expect(articles[1]).toMatchObject({ titleParagraphs: [letter], firstBodyParagraph: letterBody, lastParagraph: letterEnd });
    expect(articles[2]).toMatchObject({ titleParagraphs: [poem], firstBodyParagraph: poemFirst, lastParagraph: poemEnd });
  });
});

describe('proposeSplit: a file with no article titles (AC-12)', () => {
  it('refuses a readable file where no paragraph scores as a title', () => {
    const d = builder();
    for (let i = 0; i < 6; i++) d.body(`абзац ${i}`);

    expect(proposeSplit(d.ps)).toEqual({ kind: 'no_titles' });
  });

  it('refuses an empty paragraph list', () => {
    expect(proposeSplit([])).toEqual({ kind: 'no_titles' });
  });
});
