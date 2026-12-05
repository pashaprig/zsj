import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IssueList } from '@/modules/issues';
import type { PreviewArticleView, PreviewView } from '@/modules/ingest/server';
import { listAddress } from '../../../../_lib/list-address';

/**
 * SCR-10 preview article page (T22; AC-11, AC-13b, AC-15, AC-19, AC-20).
 *
 * Seams: AdminForm is a shell that hands `children(result)` the result registered for the form's `op` hidden field
 * (state.results[op]) — so one block can show a saved / error state while the others stay default; useFormStatus is
 * driven by `state.pending`; getPreviewArticle returns a PreviewArticleView; getPreview (the whole preview) gives
 * the article's place «Стаття 2 з 3» and the numbers that «зіставлено зі статтею N» names.
 *
 * Expected shape of `[ref]/page.tsx` (server): guard `/admin/issues/<key>/<lang>/articles/<ref>`; unknown ref ->
 * redirect to SCR-09; variant gone -> redirect to the list «variant_gone». Each block is its own AdminForm with hidden
 * variantId, version, issueKey, lang, ref, op [+ op fields] — field names as in article-actions.test.ts — and a submit
 * button that reads «Збереження…» and is disabled while pending.
 */
const state = vi.hoisted(() => ({
  guarded: '',
  pending: false,
  results: {} as Record<string, unknown>,
  listIssues: vi.fn(),
  getPreview: vi.fn(),
  getPreviewArticle: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url });
  }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  redirect: state.redirect,
  notFound: () => {
    throw Object.assign(new Error('NEXT_NOT_FOUND'), { notFound: true });
  },
}));
vi.mock('react-dom', async (orig) => ({
  ...(await orig<typeof import('react-dom')>()),
  useFormStatus: () => ({ pending: state.pending }),
}));
vi.mock('../../../../../_components/admin-form', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../../_components/admin-form')>()),
  AdminForm: (props: { children: (s: unknown) => React.ReactNode }) => {
    const probe = renderToStaticMarkup(<>{props.children(undefined)}</>);
    const m = /<input[^>]*name="op"[^>]*value="([^"]+)"|<input[^>]*value="([^"]+)"[^>]*name="op"/.exec(probe);
    return <form>{props.children(state.results[m?.[1] ?? m?.[2] ?? ''])}</form>;
  },
}));
vi.mock('../../../../../_lib/guard', () => ({
  requireAdminPage: async (p: string) => {
    state.guarded = p;
    return { id: 'sess-1', signedInAt: new Date(0), expiresAt: new Date(1) };
  },
}));
vi.mock('../actions', () => ({ correctPreview: async () => undefined, suggestTags: async () => [] }));
vi.mock('@/modules/issues/server', () => ({ listIssues: state.listIssues }));
vi.mock('@/modules/ingest/server', () => ({
  getPreview: state.getPreview,
  getPreviewArticle: state.getPreviewArticle,
}));

import ArticlePage from './page';

const RU = '0193a3c0-0000-7000-8000-00000000000b';
const UK = '0193a3c0-0000-7000-8000-00000000000a';
const BASE = '/admin/issues/2026-11/ru/articles';
const LIST: IssueList = {
  years: [2026],
  openYear: 2026,
  issues: [
    {
      key: '2026-11',
      label: '№11, 2026',
      variants: {
        uk: { state: 'no_articles', variantId: UK, coverVersion: 'v1' },
        ru: { state: 'published', variantId: RU, coverVersion: 'v7', articleCount: 78 },
      },
    },
  ],
};

const prow = (ref: string, title: string): PreviewView['articles'][number] => ({
  ref,
  title,
  beginning: 'Начало',
  length: 100,
  tags: [],
  fragment: false,
  excluded: false,
  match: null,
  problems: [],
});
const PREVIEW: PreviewView = {
  variantId: RU,
  version: 'v1',
  issue: { key: '2026-11', label: '№11, 2026' },
  language: 'ru',
  replaces: null,
  articles: [prow('r1', 'Первая'), prow('r2', 'БРОНХИТ: как помочь себе'), prow('r3', 'Кашель у детей')],
  removed: [],
};

const SEO_TITLE = 'т'.repeat(41);
const SEO_DESCRIPTION = 'о'.repeat(148);
const article = (over: Partial<PreviewArticleView> = {}): PreviewArticleView => ({
  variantId: RU,
  version: 'v1',
  issue: { key: '2026-11', label: '№11, 2026' },
  language: 'ru',
  ref: 'r2',
  title: 'БРОНХИТ: как помочь себе',
  body: [
    { kind: 'paragraph', text: 'Первый абзац статьи' },
    { kind: 'subheading', text: 'Что говорит врач' },
    { kind: 'paragraph', text: 'Второй абзац' },
    { kind: 'paragraph', text: 'Третий абзац' },
  ],
  excluded: false,
  tags: ['Бронхит'],
  seoTitle: SEO_TITLE,
  seoDescription: SEO_DESCRIPTION,
  match: null,
  matchOptions: null,
  ...over,
});
const MATCH = { articleId: 'old-2', title: 'Бронхит у детей', textChanged: true, addressChanged: true };
const OPTIONS = [
  { articleId: 'old-1', title: 'Вступление', position: 1, heldByRef: null },
  { articleId: 'old-2', title: 'Бронхит у детей', position: 2, heldByRef: 'r2' },
  { articleId: 'old-3', title: 'Кашель у детей', position: 3, heldByRef: 'r3' },
];
const REPLACE = () => article({ match: MATCH, matchOptions: OPTIONS });

const render = async (ref = 'r2') =>
  renderToStaticMarkup(
    await ArticlePage({ params: Promise.resolve({ key: '2026-11', lang: 'ru', ref }) }),
  );
const caught = (p: Promise<unknown>) =>
  p.then(
    () => undefined,
    (e: unknown) => e as { url?: string; notFound?: boolean },
  );
const count = (html: string, needle: string | RegExp) =>
  typeof needle === 'string' ? html.split(needle).length - 1 : (html.match(new RegExp(needle.source, 'g')) ?? []).length;
const hasField = (chunk: string, name: string, value: string) =>
  new RegExp(`<input[^>]*name="${name}"[^>]*value="${value}"|<input[^>]*value="${value}"[^>]*name="${name}"`).test(chunk);
/** The block form of `op`: its markup, or undefined. */
const block = (html: string, op: string) => html.split('</form>').find((c) => hasField(c, 'op', op));
/** The opening tag of the field `name` in a chunk. */
const field = (chunk: string, name: string) =>
  new RegExp(`<(?:input|textarea|select)\\b[^>]*name="${name}"[^>]*>`).exec(chunk)?.[0];
const alertTag = (html: string, text: string) => {
  const at = html.indexOf(text);
  if (at < 0) return undefined;
  const j = html.lastIndexOf('role="alert"', at);
  if (j < 0) return undefined;
  return html.slice(html.lastIndexOf('<', j), html.indexOf('>', j) + 1);
};
const SAVING = /<button[^>]*\sdisabled(=|[\s>])[^>]*>\s*Збереження…\s*<\/button>/;

beforeEach(() => {
  state.pending = false;
  state.results = {};
  state.listIssues.mockReset();
  state.listIssues.mockResolvedValue(LIST);
  state.getPreview.mockReset();
  state.getPreview.mockResolvedValue(PREVIEW);
  state.getPreviewArticle.mockReset();
  state.getPreviewArticle.mockResolvedValue(article());
  state.redirect.mockClear();
});

describe('SCR-10 default (AC-11, AC-19)', () => {
  it('reads this session’s article behind the guard, with the way back to its row and its place', async () => {
    const html = await render();
    expect(state.guarded).toBe(`${BASE}/r2`);
    expect(state.getPreviewArticle).toHaveBeenCalledWith(RU, 'sess-1', 'r2');
    expect(html).toContain('← Усі статті');
    expect(html).toContain(`href="${BASE}#r2"`);
    expect(html).toContain('Стаття 2 з 3');
  });

  it('every block form carries the page version, the variant, the address and the ref', async () => {
    const html = await render();
    for (const op of ['edit_title', 'edit_text', 'set_seo', 'exclude']) {
      const f = block(html, op);
      expect(f, op).toBeDefined();
      expect(hasField(f!, 'version', 'v1'), op).toBe(true);
      expect(hasField(f!, 'variantId', RU), op).toBe(true);
      expect(hasField(f!, 'issueKey', '2026-11'), op).toBe(true);
      expect(hasField(f!, 'lang', 'ru'), op).toBe(true);
      expect(hasField(f!, 'ref', 'r2'), op).toBe(true);
    }
  });

  it('Назва: an Input with the title and «Зберегти назву» (edit_title)', async () => {
    const f = block(await render(), 'edit_title')!;
    expect(field(f, 'title')).toMatch(/value="БРОНХИТ: как помочь себе"/);
    expect(f).toMatch(/>\s*Зберегти назву\s*<\/button>/);
  });

  it('Текст: one Textarea per block in order, a sub-heading labelled «Підзаголовок», «Зберегти текст»', async () => {
    const html = await render();
    expect(count(html, /<textarea\b[^>]*name="blockText"/)).toBe(4);
    const order = ['Первый абзац статьи', 'Что говорит врач', 'Второй абзац', 'Третий абзац'].map((t) => html.indexOf(t));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(count(html, /name="blockKind"[^>]*value="subheading"|value="subheading"[^>]*name="blockKind"/)).toBe(1);
    expect(count(html, 'Підзаголовок')).toBe(1);
    expect(html).toMatch(/>\s*Зберегти текст\s*<\/button>/);
    expect(html.indexOf('Підзаголовок')).toBeLessThan(html.indexOf('Что говорит врач'));
    expect(html.indexOf('Подзаголовок')).toBe(-1);
  });

  it('«✂ Нова стаття з цього абзацу» before blocks 2.. only (split, atBlock), never before the first', async () => {
    const html = await render();
    const splits = html.split('</form>').filter((c) => hasField(c, 'op', 'split'));
    expect(splits.some((c) => hasField(c, 'atBlock', '0'))).toBe(false);
    expect(splits.some((c) => hasField(c, 'atBlock', '1'))).toBe(true);
    expect(splits.some((c) => hasField(c, 'atBlock', '2'))).toBe(true);
    for (const s of splits) expect(hasField(s, 'ref', 'r2')).toBe(true);
    const n = count(html, '✂ Нова стаття з цього абзацу');
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThanOrEqual(3);
  });

  it('Теги: TagInput with the saved chips (the rubric label is a tag, removable)', async () => {
    const html = await render();
    expect(html).toContain('Теги');
    expect(html).toMatch(/<button[^>]*aria-label="[^"]*Бронхит[^"]*"/);
    expect(html).toMatch(/<input[^>]*type="text"/);
  });

  it('Для пошукових систем: prefilled title and description with live counters «41/70» and «148/160»', async () => {
    const html = await render();
    const f = block(html, 'set_seo')!;
    expect(html).toMatch(/<h2[^>]*>Для пошукових систем<\/h2>/);
    expect(field(f, 'seoTitle')).toContain(`value="${SEO_TITLE}"`);
    expect(f).toContain(SEO_DESCRIPTION);
    expect(f).toMatch(/<textarea\b[^>]*name="seoDescription"/);
    expect(f).toContain('41/70');
    expect(f).toContain('148/160');
    expect(f).not.toContain('text-destructive');
    expect(field(f, 'seoTitle')).not.toContain('aria-invalid="true"');
    expect(field(f, 'seoDescription')).not.toContain('aria-invalid="true"');
    expect(f).toMatch(/>\s*Зберегти\s*<\/button>/);
  });

  it('«Виключити статтю» (exclude, excluded=1) returns to SCR-09', async () => {
    const f = block(await render(), 'exclude')!;
    expect(hasField(f, 'excluded', '1')).toBe(true);
    expect(hasField(f, 'returnTo', 'list')).toBe(true);
    expect(f).toMatch(/>\s*Виключити статтю\s*<\/button>/);
  });

  it('no replace section, no select, no Alert and no status on a first upload', async () => {
    const html = await render();
    expect(html).not.toContain('Попередня версія');
    expect(html).not.toContain('<select');
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain('role="status"');
    expect(html).not.toContain('Збережено');
  });
});

describe('SCR-10 default — replace (AC-15)', () => {
  it('«Попередня версія»: a native select of the published articles in paper order plus «Нова стаття (без попередньої)» (set_match)', async () => {
    state.getPreviewArticle.mockResolvedValue(REPLACE());
    const html = await render();
    const f = block(html, 'set_match')!;
    expect(f).toBeDefined();
    expect(html).toContain('Попередня версія');
    expect(field(f, 'articleId')).toMatch(/^<select/);
    const opts = [...f.matchAll(/<option[^>]*value="([^"]*)"[^>]*>([^<]*)<\/option>/g)];
    expect(opts.map((o) => o[1])).toEqual(['', 'old-1', 'old-2', 'old-3']);
    expect(opts[0]![2]).toBe('Нова стаття (без попередньої)');
    expect(opts[1]![2]).toBe('1. Вступление');
    expect(opts[2]![2]).toBe('2. Бронхит у детей');
  });

  it('the current match is the selected option; an article without a match selects «Нова стаття»', async () => {
    state.getPreviewArticle.mockResolvedValue(REPLACE());
    const f = block(await render(), 'set_match')!;
    expect(f).toMatch(/<option[^>]*value="old-2"[^>]*\sselected(=|[\s>])|<option[^>]*\sselected(=|[\s>])[^>]*value="old-2"/);
    expect(count(f, /<option[^>]*\sselected(=|[\s>])/)).toBe(1);

    state.getPreviewArticle.mockResolvedValue(article({ match: null, matchOptions: OPTIONS }));
    const g = block(await render(), 'set_match')!;
    expect(g).toMatch(/<option[^>]*value=""[^>]*\sselected(=|[\s>])|<option[^>]*\sselected(=|[\s>])[^>]*value=""/);
  });

  it('an option held by another article reads «… — зіставлено зі статтею N» with that article’s number', async () => {
    state.getPreviewArticle.mockResolvedValue(REPLACE());
    const f = block(await render(), 'set_match')!;
    expect(f).toContain('3. Кашель у детей — зіставлено зі статтею 3');
    // the article's own match and a free option carry no such mark
    expect(count(f, 'зіставлено зі статтею')).toBe(1);
  });

  it('Badges «Текст змінено — перевірте» / «Адреса зміниться» and the note about tags and description', async () => {
    state.getPreviewArticle.mockResolvedValue(REPLACE());
    const html = await render();
    expect(count(html, /Текст змінено — перевірте</)).toBe(1);
    expect(count(html, /Адреса зміниться</)).toBe(1);
    expect(html).toContain('Теги й опис для пошукових систем узято з попередньої версії');
  });

  it('a match with unchanged text and address shows no change Badge; no match shows neither Badge nor note', async () => {
    state.getPreviewArticle.mockResolvedValue(
      article({ match: { ...MATCH, textChanged: false, addressChanged: false }, matchOptions: OPTIONS }),
    );
    let html = await render();
    expect(html).not.toContain('Текст змінено');
    expect(html).not.toContain('Адреса зміниться');
    expect(html).toContain('Теги й опис для пошукових систем узято з попередньої версії');

    state.getPreviewArticle.mockResolvedValue(article({ match: null, matchOptions: OPTIONS }));
    html = await render();
    expect(html).toContain('Попередня версія');
    expect(html).not.toContain('Текст змінено');
    expect(html).not.toContain('Теги й опис для пошукових систем узято');
  });

  it('the set_match form carries the version and the ref like the others', async () => {
    state.getPreviewArticle.mockResolvedValue(REPLACE());
    const f = block(await render(), 'set_match')!;
    expect(hasField(f, 'version', 'v1')).toBe(true);
    expect(hasField(f, 'ref', 'r2')).toBe(true);
  });
});

describe('SCR-10 default — excluded (AC-11)', () => {
  it('a default Alert «Цю статтю виключено — її не буде опубліковано.» with «Повернути»; the fields stay editable', async () => {
    state.getPreviewArticle.mockResolvedValue(article({ excluded: true }));
    const html = await render();
    const tag = alertTag(html, 'Цю статтю виключено — її не буде опубліковано.');
    expect(tag).toBeDefined();
    expect(tag).not.toContain('text-destructive');
    const back = html.split('</form>').find((c) => hasField(c, 'op', 'exclude') && hasField(c, 'excluded', '0'));
    expect(back).toMatch(/>\s*Повернути\s*<\/button>/);
    expect(field(block(html, 'edit_title')!, 'title')).not.toMatch(/\sdisabled(=|[\s>])/);
    expect(html.indexOf('Цю статтю виключено')).toBeLessThan(html.indexOf('Назва'));
  });

  it('a live article has no such Alert and no «Повернути»', async () => {
    const html = await render();
    expect(html).not.toContain('Цю статтю виключено');
    expect(html).not.toContain('Повернути');
  });
});

describe('SCR-10 success (AC-11)', () => {
  it('role="status" «Збережено» only by the block that was saved', async () => {
    state.results = { edit_title: { ok: true, version: 'v2' } };
    const html = await render();
    expect(count(html, 'role="status"')).toBe(1);
    expect(block(html, 'edit_title')).toMatch(/role="status"[^>]*>[^<]*Збережено/);
    expect(block(html, 'edit_text')).not.toContain('Збережено');
    expect(block(html, 'set_seo')).not.toContain('Збережено');
  });

  it('the same for the seo block and the match block', async () => {
    state.getPreviewArticle.mockResolvedValue(REPLACE());
    state.results = { set_seo: { ok: true, version: 'v2' }, set_match: { ok: true, version: 'v2' } };
    const html = await render();
    expect(block(html, 'set_seo')).toMatch(/role="status"[^>]*>[^<]*Збережено/);
    expect(block(html, 'set_match')).toMatch(/role="status"[^>]*>[^<]*Збережено/);
    expect(block(html, 'edit_title')).not.toContain('Збережено');
  });
});

describe('SCR-10 pending', () => {
  it('a block button is disabled and reads «Збереження…» instead of its label', async () => {
    state.pending = true;
    const html = await render();
    for (const op of ['edit_title', 'edit_text', 'set_seo']) expect(block(html, op), op).toMatch(SAVING);
    expect(html).not.toMatch(/>\s*Зберегти назву\s*</);
    expect(html).not.toMatch(/>\s*Зберегти текст\s*</);
  });

  it('not pending: no «Збереження…»', async () => {
    expect(await render()).not.toContain('Збереження…');
  });
});

describe('SCR-10 validation — search-engine fields (AC-20)', () => {
  const seoError = (f: 'seo_title' | 'seo_description') => ({
    ok: false,
    code: 'validation_error',
    version: 'v2',
    errors: [{ ref: 'r2', title: 'БРОНХИТ: как помочь себе', field: f, rule: 'length' }],
  });

  it('description: aria-invalid, «Має бути від 1 до 160 символів», destructive counter; the title is not flagged', async () => {
    state.results = { set_seo: seoError('seo_description') };
    const f = block(await render(), 'set_seo')!;
    expect(field(f, 'seoDescription')).toContain('aria-invalid="true"');
    expect(field(f, 'seoTitle')).not.toContain('aria-invalid="true"');
    expect(f).toContain('Має бути від 1 до 160 символів');
    expect(f).not.toContain('Має бути від 1 до 70 символів');
    expect(f).toMatch(/<[^>]*text-destructive[^>]*>148\/160</);
    expect(f).not.toMatch(/<[^>]*text-destructive[^>]*>41\/70</);
  });

  it('title: aria-invalid, «Має бути від 1 до 70 символів», destructive counter; the description is not flagged', async () => {
    state.results = { set_seo: seoError('seo_title') };
    const f = block(await render(), 'set_seo')!;
    expect(field(f, 'seoTitle')).toContain('aria-invalid="true"');
    expect(field(f, 'seoDescription')).not.toContain('aria-invalid="true"');
    expect(f).toContain('Має бути від 1 до 70 символів');
    expect(f).not.toContain('Має бути від 1 до 160 символів');
    expect(f).toMatch(/<[^>]*text-destructive[^>]*>41\/70</);
  });

  it('the errors of the other blocks are not shown here, and a failed seo save shows no «Збережено» in it', async () => {
    state.results = { set_seo: seoError('seo_description') };
    const html = await render();
    expect(count(html, 'Має бути від 1 до')).toBe(1);
    expect(block(html, 'set_seo')).not.toContain('Збережено');
  });
});

describe('SCR-10 conflict — match taken (AC-15)', () => {
  it('a destructive Alert naming the holder, linking to its SCR-10; the select shows the current match', async () => {
    state.getPreviewArticle.mockResolvedValue(REPLACE());
    state.results = {
      set_match: { ok: false, code: 'conflict', reason: 'match_taken', heldBy: { ref: 'r3', title: 'Кашель у детей' } },
    };
    const html = await render();
    const text = 'Цю статтю вже зіставлено зі статтею «Кашель у детей» — спершу змініть зіставлення там.';
    const tag = alertTag(html, text);
    expect(tag).toBeDefined();
    expect(tag).toContain('text-destructive');
    expect(html).toMatch(new RegExp(`<a[^>]*href="${BASE}/r3"[^>]*>`));
    const f = block(html, 'set_match')!;
    expect(f).toMatch(/<option[^>]*value="old-2"[^>]*\sselected(=|[\s>])|<option[^>]*\sselected(=|[\s>])[^>]*value="old-2"/);
    expect(f).not.toContain('Збережено');
  });
});

describe('SCR-10 edge cases and routing', () => {
  it('a text block containing <b> is shown literally in the Textarea', async () => {
    state.getPreviewArticle.mockResolvedValue(
      article({ body: [{ kind: 'paragraph', text: '<b>жирный</b>' }], title: '<i>Курс</i>' }),
    );
    const html = await render();
    expect(html).toContain('&lt;b&gt;жирный&lt;/b&gt;');
    expect(html).not.toContain('<b>жирный');
    expect(html).toContain('&lt;i&gt;Курс&lt;/i&gt;');
    expect(html).not.toContain('<i>Курс');
  });

  it('a one-block article has no «✂ Нова стаття» and still one Textarea', async () => {
    state.getPreviewArticle.mockResolvedValue(article({ body: [{ kind: 'paragraph', text: 'Единственный' }] }));
    const html = await render();
    expect(html).not.toContain('✂');
    expect(count(html, /<textarea\b[^>]*name="blockText"/)).toBe(1);
  });

  it('an unknown ref goes back to SCR-09', async () => {
    state.getPreviewArticle.mockResolvedValue(null);
    expect(await caught(render('nope'))).toMatchObject({ url: BASE });
  });

  it('a variant that is gone goes to the list of Issues «variant_gone» (SCR-07)', async () => {
    state.listIssues.mockResolvedValue({
      ...LIST,
      issues: [{ ...LIST.issues[0]!, variants: { uk: LIST.issues[0]!.variants.uk, ru: { state: 'none' } } }],
    });
    expect(await caught(render())).toMatchObject({ url: listAddress({ at: '2026-11', error: 'variant_gone' }) });
  });

  it('a malformed key or language is «not found»', async () => {
    const err = await caught(
      ArticlePage({ params: Promise.resolve({ key: 'zz', lang: 'ru', ref: 'r2' }) }),
    );
    expect(err).toMatchObject({ notFound: true });
  });
});
