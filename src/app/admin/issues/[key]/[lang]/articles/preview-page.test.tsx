import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IssueList } from '@/modules/issues';
import type { PreviewView } from '@/modules/ingest/server';

type PreviewArticleRow = PreviewView['articles'][number];

/**
 * SCR-09 preview page (T21; AC-10, AC-11, AC-13, AC-15, AC-16). Same seams as upload-page.test.tsx:
 * AdminForm is a shell, useFormStatus is driven by `state.pending`, getPreview returns a PreviewView.
 *
 * Expected shape:
 *  - page.tsx: when getPreview(variantId, session.id) returns a view and `?new=1` is absent, render SCR-09;
 *    `?notice=blocked|stale|failed` selects the top Alert (anything else is ignored).
 *  - _components/preview-row.tsx: `PreviewRow({ row, number, first, variantId, version, issueKey, lang, replace })`
 *    renders one article; its row actions are separate forms (each with hidden fields variantId, version, issueKey,
 *    lang, op, ref [, excluded]) whose submit button shows «…» and is disabled while pending.
 */
const state = vi.hoisted(() => ({
  guarded: '',
  pending: false,
  listIssues: vi.fn(),
  getPreview: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: () => {
    throw Object.assign(new Error('NEXT_NOT_FOUND'), { notFound: true });
  },
}));
vi.mock('react-dom', async (orig) => ({
  ...(await orig<typeof import('react-dom')>()),
  useFormStatus: () => ({ pending: state.pending }),
}));
vi.mock('../../../../_components/admin-form', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../_components/admin-form')>()),
  AdminForm: (props: { children: (s: unknown) => React.ReactNode }) => <form>{props.children(undefined)}</form>,
}));
vi.mock('../../../../_lib/guard', () => ({
  requireAdminPage: async (p: string) => {
    state.guarded = p;
    return { id: 'sess-1', signedInAt: new Date(0), expiresAt: new Date(1) };
  },
}));
vi.mock('./actions', () => ({ correctPreview: async () => undefined }));
vi.mock('@/modules/issues/server', () => ({ listIssues: state.listIssues }));
vi.mock('@/modules/ingest/server', () => ({ getPreview: state.getPreview }));

import ArticlesPage from './page';
import { PreviewRow } from './_components/preview-row';

const RU = '0193a3c0-0000-7000-8000-00000000000b';
const UK = '0193a3c0-0000-7000-8000-00000000000a';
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

const row = (over: Partial<PreviewArticleRow> & Pick<PreviewArticleRow, 'ref' | 'title'>): PreviewArticleRow => ({
  beginning: 'Начало текста',
  length: 980,
  tags: ['Здоровье'],
  fragment: false,
  excluded: false,
  match: null,
  problems: [],
  ...over,
});
const ROWS: PreviewArticleRow[] = [
  row({ ref: 'r1', title: 'Обложка: анонсы номера', beginning: 'Анонсы', length: 150, tags: [], fragment: true, excluded: true }),
  row({ ref: 'r2', title: 'БРОНХИТ: как помочь себе', beginning: 'Первый абзац статьи', length: 4120, tags: ['Бронхит'] }),
  row({ ref: 'r3', title: 'Письмо читателя', tags: [], problems: ['no_tag'] }),
  row({ ref: 'r4', title: 'Статья 7', tags: ['Кашель', 'Простуда'], problems: ['seo_description'] }),
  row({ ref: 'r5', title: 'Статья 8', tags: ['Сон'], problems: ['seo_title'] }),
  row({ ref: 'r6', title: 'Ещё одна', tags: [], problems: ['no_tag'] }),
  row({ ref: 'r7', title: 'Без метки', tags: [], problems: ['no_tag'] }),
];
const view = (over: Partial<PreviewView> = {}): PreviewView => ({
  variantId: RU,
  version: 'v1',
  issue: { key: '2026-11', label: '№11, 2026' },
  language: 'ru',
  replaces: null,
  articles: ROWS,
  removed: [],
  ...over,
});
const REPLACE = view({
  replaces: 78,
  articles: ROWS.map((r) =>
    r.ref === 'r2'
      ? { ...r, match: { articleId: 'old-1', title: 'Бронхит у детей', textChanged: true, addressChanged: true } }
      : r,
  ),
  removed: [
    { articleId: 'o1', title: 'Старая статья 1' },
    { articleId: 'o2', title: 'Старая статья 2' },
    { articleId: 'o3', title: 'Старая статья 3' },
  ],
});

const render = async (sp: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await ArticlesPage({
      params: Promise.resolve({ key: '2026-11', lang: 'ru' }),
      searchParams: Promise.resolve(sp),
    }),
  );
const count = (html: string, needle: string | RegExp) =>
  typeof needle === 'string' ? html.split(needle).length - 1 : (html.match(new RegExp(needle.source, 'g')) ?? []).length;
const hasField = (chunk: string, name: string, value: string) =>
  new RegExp(
    `<input[^>]*name="${name}"[^>]*value="${value}"|<input[^>]*value="${value}"[^>]*name="${name}"`,
  ).test(chunk);
/** The row-action form of `op` on `ref`: its markup, or undefined. */
const actionForm = (html: string, op: string, ref: string, excluded?: string) =>
  html
    .split('</form>')
    .find(
      (c) =>
        hasField(c, 'op', op) && hasField(c, 'ref', ref) && (excluded === undefined || hasField(c, 'excluded', excluded)),
    );
/** The opening tag of the Alert that holds `text`. */
const alertTag = (html: string, text: string) => {
  const at = html.indexOf(text);
  if (at < 0) return undefined;
  const j = html.lastIndexOf('role="alert"', at);
  if (j < 0) return undefined;
  return html.slice(html.lastIndexOf('<', j), html.indexOf('>', j) + 1);
};
const link = (ref: string) => `href="/admin/issues/2026-11/ru/articles/${ref}"`;

beforeEach(() => {
  state.pending = false;
  state.listIssues.mockReset();
  state.listIssues.mockResolvedValue(LIST);
  state.getPreview.mockReset();
  state.getPreview.mockResolvedValue(view());
});

describe('SCR-09 default (AC-10)', () => {
  it('shows the preview of this session: getPreview(variantId, session.id), back link, h1, summary', async () => {
    const html = await render();
    expect(state.getPreview).toHaveBeenCalledWith(RU, 'sess-1');
    expect(state.guarded).toBe('/admin/issues/2026-11/ru/articles');
    expect(html).toContain('← Номери');
    expect(html).toContain('href="/admin/issues?year=2026#2026-11"');
    expect(html).toMatch(/<h1[^>]*>№11, 2026 — рос\.: перегляд статей<\/h1>/);
    // excluded rows count in neither the articles nor the problems
    expect(html).toContain('6 статей · 3 без тегу · 1 виключено');
  });

  it('«Опублікувати» goes to SCR-11, «Завантажити інший файл» to SCR-08 ?new=1; no replace Alert, no hint', async () => {
    const html = await render();
    expect(html).toMatch(/<a[^>]*href="\/admin\/issues\/2026-11\/ru\/articles\/publish"[^>]*>\s*Опублікувати\s*<\/a>/);
    expect(html).toMatch(/<a[^>]*href="\/admin\/issues\/2026-11\/ru\/articles\?new=1"[^>]*>\s*Завантажити інший файл\s*<\/a>/);
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain('Публікація замінить');
    expect(html).not.toContain('Немає статей для публікації');
    expect(html).not.toContain('Нова стаття');
    expect(html).not.toContain('Замінює:');
    expect(html).not.toContain('Буде видалено');
  });

  it('one row per article in paper order, numbered «1.».. with the title as a link to SCR-10', async () => {
    const html = await render();
    const order = ROWS.map((r) => html.indexOf(link(r.ref)));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toMatch(/2\.[\s\S]*?<a[^>]*href="\/admin\/issues\/2026-11\/ru\/articles\/r2"[^>]*>БРОНХИТ: как помочь себе<\/a>/);
    expect(html).toContain('7.');
    expect(html).toContain('Первый абзац статьи');
  });

  it('length «4 120 знаків», tags as text or problem Badges', async () => {
    const html = await render();
    expect(html).toMatch(/4[\s  ]120 знаків/);
    expect(html).toMatch(/980 знаків/);
    expect(html).toContain('Теги: Бронхит');
    expect(html).toContain('Теги: Кашель, Простуда');
    expect(count(html, /Без тегу</)).toBe(3);
    expect(count(html, /SEO-назва</)).toBe(1);
    expect(count(html, /SEO-опис</)).toBe(1);
  });

  it('«↑ Приєднати до попередньої» is absent on the first row only; «Виключити» is on every live row', async () => {
    const html = await render();
    expect(actionForm(html, 'join_previous', 'r1')).toBeUndefined();
    for (const ref of ['r2', 'r3', 'r4', 'r5', 'r6', 'r7']) {
      const f = actionForm(html, 'join_previous', ref);
      expect(f, ref).toBeDefined();
      expect(f).toContain('↑ Приєднати до попередньої');
      expect(actionForm(html, 'exclude', ref, '1'), ref).toContain('Виключити');
    }
  });

  it('every action form carries the page version, the variant and the address', async () => {
    const html = await render();
    for (const f of [actionForm(html, 'join_previous', 'r2'), actionForm(html, 'exclude', 'r3', '1')]) {
      expect(f).toBeDefined();
      expect(hasField(f!, 'version', 'v1')).toBe(true);
      expect(hasField(f!, 'variantId', RU)).toBe(true);
      expect(hasField(f!, 'issueKey', '2026-11')).toBe(true);
      expect(hasField(f!, 'lang', 'ru')).toBe(true);
      expect(f).toMatch(/<button[^>]*type="submit"|<button(?![^>]*type=)/);
    }
  });

  it('a new version is what the forms carry after a re-render', async () => {
    state.getPreview.mockResolvedValue(view({ version: 'v9' }));
    const html = await render();
    expect(hasField(actionForm(html, 'exclude', 'r3', '1')!, 'version', 'v9')).toBe(true);
  });
});

describe('SCR-09 fragment / excluded (AC-11)', () => {
  it('a fragment carries «Схоже, не стаття»; an excluded row «Не буде опубліковано» and «Повернути» instead of «Виключити»', async () => {
    const html = await render();
    expect(count(html, /Схоже, не стаття</)).toBe(1);
    expect(count(html, /Не буде опубліковано</)).toBe(1);
    const back = actionForm(html, 'exclude', 'r1', '0');
    expect(back).toContain('Повернути');
    expect(actionForm(html, 'exclude', 'r1', '1')).toBeUndefined();
    expect(count(html, /Повернути</)).toBe(1);
  });

  it('every article excluded: «Опублікувати» is a disabled button with the hint «Немає статей для публікації»', async () => {
    state.getPreview.mockResolvedValue(view({ articles: ROWS.map((r) => ({ ...r, excluded: true, problems: [] })) }));
    const html = await render();
    expect(html).toMatch(/<button[^>]*\sdisabled(=|[\s>])[^>]*>\s*Опублікувати\s*<\/button>/);
    expect(html).not.toMatch(/<a[^>]*articles\/publish/);
    expect(html).toContain('Немає статей для публікації');
    expect(html).toContain('0 статей · 0 без тегу · 7 виключено');
  });
});

describe('SCR-09 replace (AC-15)', () => {
  it('destructive Alert «Публікація замінить 78 опублікованих статей.» under the h1', async () => {
    state.getPreview.mockResolvedValue(REPLACE);
    const html = await render();
    const tag = alertTag(html, 'Публікація замінить 78 опублікованих статей.');
    expect(tag).toBeDefined();
    expect(tag).toContain('text-destructive');
    expect(html.indexOf('</h1>')).toBeLessThan(html.indexOf('Публікація замінить 78'));
  });

  it('rows: «Замінює: <earlier title>» + «Текст змінено — перевірте» + «Адреса зміниться», or «Нова стаття»', async () => {
    state.getPreview.mockResolvedValue(REPLACE);
    const html = await render();
    expect(html).toContain('Замінює: Бронхит у детей');
    expect(count(html, /Текст змінено — перевірте</)).toBe(1);
    expect(count(html, /Адреса зміниться</)).toBe(1);
    // r3..r7 have no match; the excluded fragment r1 is not offered as a new article
    expect(count(html, /Нова стаття</)).toBeGreaterThanOrEqual(5);
  });

  it('a matched row with unchanged text and address shows neither change Badge', async () => {
    state.getPreview.mockResolvedValue(
      view({
        replaces: 78,
        articles: [row({ ref: 'r1', title: 'Т', match: { articleId: 'o', title: 'Т', textChanged: false, addressChanged: false } })],
      }),
    );
    const html = await render();
    expect(html).toContain('Замінює: Т');
    expect(html).not.toContain('Текст змінено');
    expect(html).not.toContain('Адреса зміниться');
  });

  it('after the rows «Буде видалено (3)» lists the removed titles', async () => {
    state.getPreview.mockResolvedValue(REPLACE);
    const html = await render();
    expect(html).toMatch(/<h2[^>]*>Буде видалено \(3\)<\/h2>/);
    for (const t of ['Старая статья 1', 'Старая статья 2', 'Старая статья 3'])
      expect(html.indexOf(t)).toBeGreaterThan(html.indexOf(link('r7')));
  });

  it('first upload (replaces: null) shows none of it, even if the list of removed is empty', async () => {
    const html = await render();
    expect(html).not.toContain('Буде видалено');
  });
});

describe('SCR-09 pending', () => {
  it('a row action button is disabled and reads «…»', async () => {
    state.pending = true;
    const html = await render();
    expect(html).toMatch(/<button[^>]*\sdisabled(=|[\s>])[^>]*>\s*…\s*<\/button>/);
    expect(html).not.toContain('↑ Приєднати до попередньої');
    expect(html).not.toMatch(/>\s*Виключити\s*</);
  });

  it('not pending: no «…» button', async () => {
    expect(await render()).not.toMatch(/>\s*…\s*<\/button>/);
  });

  it('PreviewRow on its own: pending is per form', () => {
    state.pending = true;
    const html = renderToStaticMarkup(
      <PreviewRow
        row={ROWS[2]!}
        number={3}
        first={false}
        variantId={RU}
        version="v1"
        issueKey="2026-11"
        lang="ru"
        replace={false}
      />,
    );
    expect(html).toMatch(/<button[^>]*\sdisabled(=|[\s>])[^>]*>\s*…\s*<\/button>/);
  });
});

describe('SCR-09 validation — publishing blocked (AC-13)', () => {
  it('destructive Alert, focusable, names untagged articles and seo fields as links to SCR-10', async () => {
    const html = await render({ notice: 'blocked' });
    const tag = alertTag(html, 'Не можна опублікувати:');
    expect(tag).toBeDefined();
    expect(tag).toContain('text-destructive');
    expect(html).toContain('Без тегу — кожна стаття має мати хоча б один тег:');
    expect(html).toContain('Назва для пошукових систем має бути від 1 до 70 символів / опис — від 1 до 160:');
    // focus target: a tabindex=-1 container wraps the alert (as FocusOnAnswer does in SCR-08)
    expect(html).toMatch(/tabindex="-1"[^>]*>(?:(?!<\/div>).)*role="alert"/s);
    // the title links appear twice: once in the Alert, once on the row
    for (const ref of ['r3', 'r6', 'r7', 'r4', 'r5']) expect(count(html, link(ref)), ref).toBe(2);
    for (const ref of ['r1', 'r2']) expect(count(html, link(ref)), ref).toBe(1);
    expect(html).toContain('Статья 7 — опис');
    expect(html).toContain('Статья 8 — назва');
  });

  it('without the notice the Alert is absent', async () => {
    const html = await render();
    expect(html).not.toContain('Не можна опублікувати');
    for (const ref of ['r3', 'r4']) expect(count(html, link(ref))).toBe(1);
  });
});

describe('SCR-09 conflict — preview changed', () => {
  it('shows the current preview with a default Alert', async () => {
    const html = await render({ notice: 'stale' });
    const text = 'Перегляд змінився в іншій вкладці або новим файлом. Показано поточний — перевірте й повторіть дію.';
    const tag = alertTag(html, text);
    expect(tag).toBeDefined();
    expect(tag).not.toContain('text-destructive');
    expect(html).toContain('БРОНХИТ: как помочь себе');
    expect(html).toContain('6 статей · 3 без тегу · 1 виключено');
  });
});

describe('SCR-09 error — publishing failed', () => {
  it('destructive Alert with the fixed text; «Опублікувати» stays available', async () => {
    const html = await render({ notice: 'failed' });
    const text =
      'Не вдалося опублікувати. Жодна стаття не стала публічною (опубліковані раніше лишилися як були). Перегляд з усіма виправленнями й тегами збережено — спробуйте ще раз.';
    expect(alertTag(html, text)).toContain('text-destructive');
    expect(html).toMatch(/<a[^>]*articles\/publish"[^>]*>\s*Опублікувати\s*<\/a>/);
  });

  it('an unknown notice is ignored', async () => {
    expect(await render({ notice: 'whatever' })).not.toContain('role="alert"');
  });
});

describe('SCR-09 edge cases and routing', () => {
  it('a title with <i> is shown literally, never as HTML', async () => {
    state.getPreview.mockResolvedValue(
      view({ articles: [row({ ref: 'r1', title: '<i>Курс</i> здоров’я', beginning: '<b>жирный</b>' })] }),
    );
    const html = await render();
    expect(html).toContain('&lt;i&gt;Курс&lt;/i&gt; здоров’я');
    expect(html).toContain('&lt;b&gt;жирный&lt;/b&gt;');
    expect(html).not.toContain('<i>Курс');
    expect(html).not.toContain('<b>жирный');
  });

  it('the first and only row has no «Приєднати»', async () => {
    state.getPreview.mockResolvedValue(view({ articles: [ROWS[1]!] }));
    const html = await render();
    expect(html).not.toContain('Приєднати');
    expect(html).toContain('Виключити');
  });

  it('`?new=1` still shows the upload form, not the preview (T20)', async () => {
    const html = await render({ new: '1' });
    expect(html).toContain('Файл Word');
    expect(html).not.toContain('перегляд статей');
  });

  it('the upload form shows when there is no preview', async () => {
    state.getPreview.mockResolvedValue(null);
    const html = await render();
    expect(html).toContain('Файл Word');
  });
});
