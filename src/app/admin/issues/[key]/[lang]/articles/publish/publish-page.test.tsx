import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IssueList } from '@/modules/issues';
import type { PublishCheck } from '@/modules/ingest/server';

/**
 * SCR-11 publish confirmation (T23; AC-13, AC-14, AC-15, AC-16). Seams as in preview-page.test.tsx:
 * AdminForm is a shell that records its `action` and `formKey`, useFormStatus is driven by `state.pending`,
 * next/navigation `redirect` throws `{ url }`.
 *
 * Expected shape:
 *  - page.tsx (default export `PublishPage({ params })`): `requireAdminPage('/admin/issues/<key>/<lang>/articles/publish')`
 *    first; the variant id comes from listIssues; `checkPublish(variantId, session.id)`;
 *    `blocked` -> redirect(`<base>?notice=blocked`), `no_preview` -> redirect(`<base>`) (SCR-08), a bad key -> notFound().
 *  - publish-form.tsx: AdminForm around the `publishVariant` server action from `../actions`; its `formKey` is SCR-08's
 *    address (`<base>`), because after a session ended the Admin lands on SCR-08 (screens.md SCR-12 note).
 *    Hidden fields: variantId, version, issueKey, lang.
 */
const state = vi.hoisted(() => ({
  guarded: '',
  pending: false,
  action: undefined as undefined | ((prev: unknown, fd: FormData) => Promise<unknown>),
  formKey: '',
  listIssues: vi.fn(),
  checkPublish: vi.fn(),
  publishVariant: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url });
  }),
}));

vi.mock('next/navigation', () => ({
  redirect: state.redirect,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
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
  AdminForm: (props: {
    action: (prev: unknown, fd: FormData) => Promise<unknown>;
    formKey: string;
    children: (s: unknown) => React.ReactNode;
  }) => {
    state.action = props.action;
    state.formKey = props.formKey;
    return <form>{props.children(undefined)}</form>;
  },
}));
vi.mock('../../../../../_lib/guard', () => ({
  requireAdminPage: async (p: string) => {
    state.guarded = p;
    return { id: 'sess-1', signedInAt: new Date(0), expiresAt: new Date(1) };
  },
}));
vi.mock('../actions', () => ({ publishVariant: state.publishVariant }));
vi.mock('@/modules/issues/server', () => ({ listIssues: state.listIssues }));
vi.mock('@/modules/ingest/server', () => ({ checkPublish: state.checkPublish }));

import PublishPage from './page';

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
const FIRST: PublishCheck = { kind: 'ready', version: 'v3', articles: 80, replaces: null };
const REPLACE: PublishCheck = {
  kind: 'ready',
  version: 'v3',
  articles: 79,
  replaces: 78,
  removed: 3,
  addressesChanged: 5,
};

/** Static markup escapes the apostrophe; screens.md writes it plain. */
const render = async (key = '2026-11', lang = 'ru') =>
  renderToStaticMarkup(await PublishPage({ params: Promise.resolve({ key, lang }) })).replaceAll('&#x27;', "'");
const caught = (p: Promise<unknown>) =>
  p.then(
    () => undefined,
    (e: unknown) => e as { url?: string; notFound?: boolean },
  );
const hasField = (html: string, name: string, value: string) =>
  new RegExp(`<input[^>]*name="${name}"[^>]*value="${value}"|<input[^>]*value="${value}"[^>]*name="${name}"`).test(html);
/** The opening tag of the Alert that holds `text`. */
const alertTag = (html: string, text: string) => {
  const at = html.indexOf(text);
  if (at < 0) return undefined;
  const j = html.lastIndexOf('role="alert"', at);
  if (j < 0) return undefined;
  return html.slice(html.lastIndexOf('<', j), html.indexOf('>', j) + 1);
};

beforeEach(() => {
  state.pending = false;
  state.action = undefined;
  state.formKey = '';
  state.guarded = '';
  state.listIssues.mockReset();
  state.listIssues.mockResolvedValue(LIST);
  state.checkPublish.mockReset();
  state.checkPublish.mockResolvedValue(FIRST);
  state.publishVariant.mockReset();
  state.redirect.mockClear();
});

describe('SCR-11 first publish (AC-14)', () => {
  it('guards the page, runs the check for this session, shows the back link and the h1', async () => {
    const html = await render();
    expect(state.guarded).toBe(`${BASE}/publish`);
    expect(state.checkPublish).toHaveBeenCalledWith(RU, 'sess-1');
    expect(html).toMatch(new RegExp(`<a[^>]*href="${BASE}"[^>]*>\\s*← До перегляду\\s*</a>`));
    expect(html).toMatch(/<h1[^>]*>Опублікувати статті №11, 2026 — російська версія\?<\/h1>/);
  });

  it('a destructive Alert with the count and the irreversibility warning, and nothing about a replace', async () => {
    const html = await render();
    const text =
      "80 статей стануть публічними: з'являться в пошуку, в архіві та за своїми адресами. Скасувати публікацію неможливо.";
    const tag = alertTag(html, text);
    expect(tag).toBeDefined();
    expect(tag).toContain('text-destructive');
    expect(html).not.toContain('буде замінено');
    expect(html).not.toContain('буде видалено');
    expect(html).not.toContain('зміниться адреса');
  });

  it('«Так, опублікувати» submits, «Скасувати» is a link back to SCR-09; the form carries the page version', async () => {
    const html = await render();
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>\s*Так, опублікувати\s*<\/button>/);
    expect(html).not.toMatch(/<button[^>]*\sdisabled(=|[\s>])/);
    expect(html).toMatch(new RegExp(`<a[^>]*href="${BASE}"[^>]*>\\s*Скасувати\\s*</a>`));
    expect(hasField(html, 'version', 'v3')).toBe(true);
    expect(hasField(html, 'variantId', RU)).toBe(true);
    expect(hasField(html, 'issueKey', '2026-11')).toBe(true);
    expect(hasField(html, 'lang', 'ru')).toBe(true);
    expect(html).not.toContain('Публікую');
  });

  it('a new version is what the form carries', async () => {
    state.checkPublish.mockResolvedValue({ ...FIRST, version: 'v9' });
    expect(hasField(await render(), 'version', 'v9')).toBe(true);
  });

  it('the Ukrainian variant reads «українська версія» and uses its own variant id', async () => {
    const html = await render('2026-11', 'uk');
    expect(state.checkPublish).toHaveBeenCalledWith(UK, 'sess-1');
    expect(html).toMatch(/<h1[^>]*>Опублікувати статті №11, 2026 — українська версія\?<\/h1>/);
    expect(html).toContain('href="/admin/issues/2026-11/uk/articles"');
  });
});

describe('SCR-11 replace (AC-15)', () => {
  it('names every count, in order, in a destructive Alert', async () => {
    state.checkPublish.mockResolvedValue(REPLACE);
    const html = await render();
    const lines = [
      '78 опублікованих статей буде замінено 79 новими.',
      '3 буде видалено — їхні адреси стануть «сторінку не знайдено».',
      'У 5 статей зміниться адреса — старі адреси вестимуть на нові.',
      'Скасувати неможливо.',
    ];
    const at = lines.map((l) => html.indexOf(l));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(alertTag(html, lines[0]!)).toContain('text-destructive');
    expect(html).not.toContain('стануть публічними');
  });

  it('no removed and no changed address: only the «буде замінено» line', async () => {
    state.checkPublish.mockResolvedValue({ ...REPLACE, removed: 0, addressesChanged: 0 });
    const html = await render();
    expect(html).toContain('78 опублікованих статей буде замінено 79 новими.');
    expect(html).toContain('Скасувати неможливо.');
    expect(html).not.toContain('буде видалено');
    expect(html).not.toContain('зміниться адреса');
  });

  it('only removed articles: the address line is left out', async () => {
    state.checkPublish.mockResolvedValue({ ...REPLACE, addressesChanged: 0 });
    const html = await render();
    expect(html).toContain('3 буде видалено');
    expect(html).not.toContain('зміниться адреса');
  });

  it('only changed addresses: the removed line is left out', async () => {
    state.checkPublish.mockResolvedValue({ ...REPLACE, removed: 0 });
    const html = await render();
    expect(html).toContain('У 5 статей зміниться адреса');
    expect(html).not.toContain('буде видалено');
  });
});

describe('SCR-11 pending (double click)', () => {
  it('the submit button reads «Публікую… (до 2 хвилин)» and both buttons are disabled', async () => {
    state.pending = true;
    const html = await render();
    expect(html).toMatch(/<button[^>]*\sdisabled(=|[\s>])[^>]*>\s*Публікую… \(до 2 хвилин\)\s*<\/button>/);
    expect(html).toMatch(/<button[^>]*\sdisabled(=|[\s>])[^>]*>\s*Скасувати\s*<\/button>/);
    expect(html).not.toContain('Так, опублікувати');
    expect(html).not.toMatch(/<a[^>]*>\s*Скасувати\s*<\/a>/);
  });

  it('not pending: no pending text', async () => {
    expect(await render()).not.toContain('Публікую…');
  });
});

describe('SCR-11 redirects on open (AC-13, edge: published in another tab)', () => {
  it('blocked -> SCR-09 with ?notice=blocked; no confirmation shown', async () => {
    state.checkPublish.mockResolvedValue({ kind: 'blocked', untagged: [{ ref: 'r3', title: 'Т' }], seo: [] });
    expect(await caught(render())).toMatchObject({ url: `${BASE}?notice=blocked` });
  });

  it('no_preview -> SCR-08 of the variant', async () => {
    state.checkPublish.mockResolvedValue({ kind: 'no_preview' });
    expect(await caught(render())).toMatchObject({ url: BASE });
  });

  it('a malformed address is a 404 and nothing is checked', async () => {
    expect(await caught(render('nope', 'ru'))).toMatchObject({ notFound: true });
    expect(await caught(render('2026-11', 'de'))).toMatchObject({ notFound: true });
    expect(state.checkPublish).not.toHaveBeenCalled();
  });
});

describe('SCR-11 form wiring (AC-16)', () => {
  it('the form key is SCR-08 of the variant, so a session ended returns there', async () => {
    await render();
    expect(state.formKey).toBe(BASE);
  });

  it('the form action hands the server action its answer back, SESSION_ENDED included', async () => {
    await render();
    const fd = new FormData();
    fd.set('version', 'v3');
    state.publishVariant.mockResolvedValue('session_ended');
    expect(await state.action!(undefined, fd)).toBe('session_ended');
    expect(state.publishVariant).toHaveBeenCalledTimes(1);
    expect(state.publishVariant.mock.calls[0]![1]).toBe(fd);
  });
});
