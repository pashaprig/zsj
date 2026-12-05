import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IssueList } from '@/modules/issues';

/**
 * SCR-08 upload page (T20; AC-10, AC-12, AC-15, AC-16, AC-17). Seams, as in delete-page.test.tsx:
 *  - AdminForm is replaced by a shell that hands its render-prop `state.injected` and records its `action`;
 *  - useFormStatus is driven by `state.pending`.
 * The form's answer state (what AdminForm's action returns) is expected to be one of:
 *   { kind: 'refused', reason: 'file_required'|'file_too_large'|'legacy_format'|'not_docx'|'unreadable'|'no_titles', format?: string }
 *   { kind: 'not_found' } | { kind: 'error' }   (and 'ok' is never shown: success → router.refresh()).
 */
const state = vi.hoisted(() => ({
  signedIn: true,
  guarded: '',
  injected: undefined as unknown,
  pending: false,
  action: undefined as undefined | ((prev: unknown, fd: FormData) => Promise<unknown>),
  formKey: '',
  refresh: vi.fn(),
  listIssues: vi.fn(),
  getPreview: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: state.refresh }),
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
  AdminForm: (props: {
    action: (prev: unknown, fd: FormData) => Promise<unknown>;
    formKey: string;
    children: (s: unknown) => React.ReactNode;
  }) => {
    state.action = props.action;
    state.formKey = props.formKey;
    return <form>{props.children(state.injected)}</form>;
  },
}));
vi.mock('../../../../_lib/guard', () => ({
  requireAdminPage: async (p: string) => {
    state.guarded = p;
    if (!state.signedIn)
      throw Object.assign(new Error('NEXT_REDIRECT'), { url: `/admin/sign-in?next=${p}` });
    return { id: 'sess-1', signedInAt: new Date(0), expiresAt: new Date(1) };
  },
}));
vi.mock('@/modules/issues/server', () => ({ listIssues: state.listIssues }));
vi.mock('@/modules/ingest/server', () => ({ getPreview: state.getPreview }));

import ArticlesPage from './page';
import { UploadForm } from './upload-form';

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
    {
      key: '2026-12',
      label: '№12, 2026',
      variants: { uk: { state: 'none' }, ru: { state: 'none' } },
    },
  ],
};
const params = (key: string, lang: string, searchParams: Record<string, string> = {}) => ({
  params: Promise.resolve({ key, lang }),
  searchParams: Promise.resolve(searchParams),
});
const page = async (key: string, lang: string, sp: Record<string, string> = {}) =>
  renderToStaticMarkup(await ArticlesPage(params(key, lang, sp)));
const form = (published: number | null = null) =>
  renderToStaticMarkup(
    <UploadForm
      variantId={published === null ? UK : RU}
      issueKey="2026-11"
      language={published === null ? 'uk' : 'ru'}
      label="№11, 2026"
      publishedCount={published}
    />,
  );
const caught = (p: Promise<unknown>) =>
  p.then(
    () => undefined,
    (e: unknown) => e as { url?: string; notFound?: boolean },
  );

beforeEach(() => {
  state.signedIn = true;
  state.injected = undefined;
  state.pending = false;
  state.action = undefined;
  state.refresh.mockReset();
  state.listIssues.mockReset();
  state.listIssues.mockResolvedValue(LIST);
  state.getPreview.mockReset();
  state.getPreview.mockResolvedValue(null);
  vi.unstubAllGlobals();
});

describe('SCR-08 default (AC-10)', () => {
  it('no published articles: back link, h1, labelled .docx file field, hint, «Завантажити» and «Скасувати»', async () => {
    const html = await page('2026-11', 'uk');
    expect(state.guarded).toBe('/admin/issues/2026-11/uk/articles');
    expect(html).toContain('← Номери');
    expect(html).toContain('href="/admin/issues?year=2026#2026-11"');
    expect(html).toContain('<h1');
    expect(html).toContain('№11, 2026 — українська версія: статті');
    expect(html).toContain('Файл Word');
    expect(html).toMatch(/<input[^>]*type="file"[^>]*accept="\.docx"|<input[^>]*accept="\.docx"[^>]*type="file"/);
    expect(html).toContain('name="file"');
    expect(html).toContain('.docx, до 10 МБ');
    expect(html).toContain('Завантажити');
    expect(html).toContain('Скасувати');
    expect(html).not.toContain('Публікація замінить');
    expect(html).not.toContain('role="alert"');
    expect(state.formKey).toBe('/admin/issues/2026-11/uk/articles');
  });

  it('the form is addressed by the resolved variant id: no hidden field is needed, the action posts to it', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ preview: {} }, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    form();
    const fd = new FormData();
    fd.set('file', new File(['x'], 'a.docx'));
    await state.action!(undefined, fd);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe(`/admin/api/variants/${UK}/articles`);
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ method: 'POST' });
  });

  it('a session holding a preview and `?new=1` still shows this form (T21 renders SCR-09 otherwise)', async () => {
    state.getPreview.mockResolvedValue({ variantId: UK });
    const html = await page('2026-11', 'uk', { new: '1' });
    expect(html).toContain('Файл Word');
  });
});

describe('SCR-08 default — replace (AC-15)', () => {
  it('Published variant: destructive Alert with the real count above the field', async () => {
    const html = await page('2026-11', 'ru');
    expect(html).toContain('№11, 2026 — російська версія: статті');
    expect(html).toContain('role="alert"');
    expect(html).toContain(
      'Публікація замінить 78 опублікованих статей цієї версії. До публікації читачі бачать їх як зараз.',
    );
    expect(html.indexOf('Публікація замінить')).toBeLessThan(html.indexOf('Файл Word'));
  });

  it('the form takes the count from publishedCount', () => {
    expect(form(5)).toContain('Публікація замінить 5 опублікованих статей цієї версії.');
    expect(form(null)).not.toContain('Публікація замінить');
  });
});

describe('SCR-08 pending', () => {
  it('«Читаю файл…» disabled, the field disabled, «Це може тривати до 30 секунд.» with role=status', () => {
    state.pending = true;
    const html = form();
    expect(html).toContain('Читаю файл…');
    expect(html).toMatch(/<button[^>]*disabled[^>]*>\s*Читаю файл…/);
    expect(html).toMatch(/<fieldset[^>]*disabled/);
    expect(html).toMatch(/role="status"[^>]*>Це може тривати до 30 секунд\./);
  });

  it('not pending: no status line', () => {
    expect(form()).not.toContain('Це може тривати до 30 секунд.');
  });
});

describe('SCR-08 validation — file refused (AC-12)', () => {
  const reasons: [string, string, string?][] = [
    ['file_required', 'Оберіть файл'],
    ['file_too_large', 'Файл більший за 10 МБ'],
    ['legacy_format', 'відкрийте його у Word і збережіть як .docx', 'rtf'],
    ['not_docx', 'Це не документ Word у форматі .docx'],
    ['unreadable', 'Файл не вдається прочитати — можливо, він пошкоджений'],
    ['no_titles', 'У файлі не знайдено заголовків статей'],
  ];

  it.each(reasons)('%s: destructive Alert inside the focus target', (reason, text, format) => {
    state.injected = { kind: 'refused', reason, ...(format ? { format } : {}) };
    const html = form();
    expect(html).toContain(text);
    expect(html).toContain('role="alert"');
    // the alert sits inside the focusable (tabindex=-1) FocusOnAnswer container, before the field
    expect(html).toMatch(/tabindex="-1"[^>]*>(?:(?!<\/div>).)*role="alert"(?:(?!<\/div>).)*<\/div>/s);
    expect(html.indexOf(text)).toBeLessThan(html.indexOf('Файл Word'));
  });

  it('legacy_format names the older formats', () => {
    state.injected = { kind: 'refused', reason: 'legacy_format', format: 'doc' };
    expect(form()).toContain('Це файл .doc (.rtf, .odt) — відкрийте його у Word і збережіть як .docx');
  });

  it('the file field is still there for a new choice', () => {
    state.injected = { kind: 'refused', reason: 'not_docx' };
    expect(form()).toContain('type="file"');
  });
});

describe('SCR-08 error', () => {
  it('500 or network: «Не вдалося прочитати файл. Спробуйте ще раз.» and the field stays', () => {
    state.injected = { kind: 'error' };
    const html = form();
    expect(html).toContain('Не вдалося прочитати файл. Спробуйте ще раз.');
    expect(html).toContain('role="alert"');
    expect(html).toContain('type="file"');
  });
});

describe('SCR-08 error — no variant (AC-17)', () => {
  const NO_VARIANT = 'Спершу створіть номер і його версію з обкладинкою.';

  it('Issue exists, variant does not: the Alert and «До номерів», no file field, no form buttons', async () => {
    const html = await page('2026-12', 'uk');
    expect(html).toContain(NO_VARIANT);
    expect(html).toContain('role="alert"');
    expect(html).toContain('До номерів');
    expect(html).toContain('href="/admin/issues?year=2026#2026-12"');
    expect(html).not.toContain('type="file"');
    expect(html).not.toContain('Завантажити');
    expect(html).not.toContain('Скасувати');
  });

  it('Issue that does not exist at all: the same state (AC-17), not a 404', async () => {
    state.listIssues.mockResolvedValue({ years: [2026], openYear: 2026, issues: [] });
    const html = await page('2026-12', 'uk');
    expect(html).toContain(NO_VARIANT);
    expect(html).not.toContain('type="file"');
    expect(html).toContain('href="/admin/issues"');
  });

  it('a 404 from the route (variant deleted meanwhile) shows the same state in the form', () => {
    state.injected = { kind: 'not_found' };
    const html = form();
    expect(html).toContain(NO_VARIANT);
    expect(html).toContain('До номерів');
    expect(html).not.toContain('type="file"');
  });

  it.each([
    ['a key that does not parse', '2026-7', 'uk'],
    ['an unknown language', '2026-11', 'en'],
  ])('page not found for %s', async (_n, key, lang) => {
    expect(await caught(page(key, lang))).toMatchObject({ notFound: true });
  });
});

describe('SCR-08 redirect (AC-16)', () => {
  it('no session: redirected to sign-in, nothing looked up', async () => {
    state.signedIn = false;
    expect(await caught(page('2026-11', 'ru'))).toMatchObject({
      url: '/admin/sign-in?next=/admin/issues/2026-11/ru/articles',
    });
    expect(state.listIssues).not.toHaveBeenCalled();
  });
});

describe('SCR-08 form action: size pre-check, route answers, success, session ended', () => {
  const send = async (file: File | null) => {
    form();
    const fd = new FormData();
    if (file) fd.set('file', file);
    return state.action!(undefined, fd);
  };
  const answer = (status: number, body: unknown) =>
    vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

  it('a 12 MB file is refused in the browser and nothing is sent', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const big = new File([new Uint8Array(12 * 1024 * 1024)], 'big.docx');
    expect(await send(big)).toMatchObject({ kind: 'refused', reason: 'file_too_large' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('no file chosen: file_required, nothing sent', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(await send(new File([], ''))).toMatchObject({ kind: 'refused', reason: 'file_required' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['file_required', 'file_too_large', 'not_docx', 'unreadable', 'no_titles'])(
    '400 details.file.reason %s becomes a refusal',
    async (reason) => {
      vi.stubGlobal('fetch', answer(400, { error: { code: 'validation_error', details: { file: { reason } } } }));
      expect(await send(new File(['x'], 'a.docx'))).toMatchObject({ kind: 'refused', reason });
    },
  );

  it('400 legacy_format keeps the detected format', async () => {
    vi.stubGlobal(
      'fetch',
      answer(400, { error: { details: { file: { reason: 'legacy_format', format: 'rtf' } } } }),
    );
    expect(await send(new File(['x'], 'a.rtf'))).toMatchObject({
      kind: 'refused',
      reason: 'legacy_format',
      format: 'rtf',
    });
  });

  it('400 details.body = malformed is shown as an error', async () => {
    vi.stubGlobal('fetch', answer(400, { error: { details: { body: 'malformed' } } }));
    expect(await send(new File(['x'], 'a.docx'))).toMatchObject({ kind: 'error' });
  });

  it('404 → not_found, 500 → error, network failure → error', async () => {
    vi.stubGlobal('fetch', answer(404, { error: { code: 'not_found' } }));
    expect(await send(new File(['x'], 'a.docx'))).toMatchObject({ kind: 'not_found' });
    vi.stubGlobal('fetch', answer(500, { error: { code: 'internal_error' } }));
    expect(await send(new File(['x'], 'a.docx'))).toMatchObject({ kind: 'error' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network')));
    expect(await send(new File(['x'], 'a.docx'))).toMatchObject({ kind: 'error' });
  });

  it('401 → the session-ended signal AdminForm turns into SCR-12', async () => {
    vi.stubGlobal('fetch', answer(401, { error: { code: 'unauthorized' } }));
    const { SESSION_ENDED } = await import('../../../../_lib/session-ended');
    expect(await send(new File(['x'], 'a.docx'))).toBe(SESSION_ENDED);
  });

  it('200 → router.refresh() so the same address renders the preview', async () => {
    vi.stubGlobal(
      'fetch',
      answer(200, { preview: { variant_id: UK, version: 1, article_count: 3, replaces: null } }),
    );
    await send(new File(['x'], 'a.docx'));
    expect(state.refresh).toHaveBeenCalledTimes(1);
  });

  it('a refusal does not refresh', async () => {
    vi.stubGlobal('fetch', answer(400, { error: { details: { file: { reason: 'not_docx' } } } }));
    await send(new File(['x'], 'a.docx'));
    expect(state.refresh).not.toHaveBeenCalled();
  });
});

describe('admin guard covers the new page (AC-16)', () => {
  it('articles/page.tsx exists and calls requireAdminPage first', () => {
    const rel = 'issues/[key]/[lang]/articles/page.tsx';
    const text = readFileSync(path.resolve(process.cwd(), 'src/app/admin', rel), 'utf8');
    // tests/admin-guard.test.ts walks the tree and checks this very file; here only that it is there and guarded.
    expect(text).toMatch(/export default async function \w+\([^)]*\)\s*\{\s*await requireAdminPage\(/);
  });
});
