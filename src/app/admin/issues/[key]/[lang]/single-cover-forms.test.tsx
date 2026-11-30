import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IssueList } from '@/modules/issues';

const state = vi.hoisted(() => ({ signedIn: true, guarded: '', listIssues: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  notFound: () => {
    throw Object.assign(new Error('NEXT_NOT_FOUND'), { notFound: true });
  },
}));
vi.mock('../../../_lib/guard', () => ({
  requireAdminPage: async (path: string) => {
    state.guarded = path;
    if (!state.signedIn)
      throw Object.assign(new Error('NEXT_REDIRECT'), { url: `/admin/sign-in?next=${path}` });
    return { signedInAt: new Date(0), expiresAt: new Date(1) };
  },
}));
vi.mock('@/modules/issues/server', () => ({ listIssues: state.listIssues }));

import { AddVariantForm } from './add/add-variant-form';
import AddVariantPage from './add/page';
import { ReplaceCoverForm } from './cover/replace-cover-form';
import ReplaceCoverPage from './cover/page';
import { singleCoverView } from './single-cover-view';

const RU = '0193a3c0-0000-7000-8000-00000000000b';
const LIST: IssueList = {
  years: [2026],
  openYear: 2026,
  issues: [
    {
      key: '2026-11',
      label: '№11, 2026',
      variants: {
        uk: { state: 'none' },
        ru: { state: 'published', variantId: RU, coverVersion: 'v7', articleCount: 78 },
      },
    },
  ],
};
const params = (key: string, lang: string) => ({ params: Promise.resolve({ key, lang }) });
const caught = (p: Promise<unknown>) =>
  p.then(
    () => undefined,
    (e: unknown) => e as { url?: string; notFound?: boolean },
  );

beforeEach(() => {
  state.signedIn = true;
  state.listIssues.mockReset();
  state.listIssues.mockResolvedValue(LIST);
});

describe('singleCoverView', () => {
  it('maps a rejected picture, a taken language and a failure (AC-03, AC-06)', () => {
    expect(
      singleCoverView({ kind: 'invalid', fields: [], covers: [{ reason: 'unreadable' }], tooLarge: false }),
    ).toMatchObject({ cover: 'unreadable', takenVariantId: null, failure: null });
    expect(
      singleCoverView({ kind: 'conflict', details: { reason: 'language_taken', variant_id: RU } }),
    ).toMatchObject({
      takenVariantId: RU,
    });
    expect(singleCoverView({ kind: 'error' }).failure).toBe('Не вдалося зберегти. Спробуйте ще раз.');
    expect(singleCoverView({ kind: 'invalid', fields: [], covers: [], tooLarge: true }).failure).toBe(
      'Файли завеликі',
    );
  });
});

describe('SCR-03 add variant (AC-05, AC-06)', () => {
  it('default: the Issue and language in the heading, one CoverPicker, «Додати»', async () => {
    const html = renderToStaticMarkup(await AddVariantPage(params('2026-11', 'uk')));
    expect(state.guarded).toBe('/admin/issues/2026-11/uk/add');
    expect(html).toContain('№11, 2026 — українська версія');
    expect(html).toContain('type="file"');
    expect(html).toContain('Додати');
    expect(html).toContain('href="/admin/issues?year=2026#2026-11"');
  });

  it('conflict when opened for a taken language: no picker, offers replacing that Cover', async () => {
    const html = renderToStaticMarkup(await AddVariantPage(params('2026-11', 'ru')));
    expect(html).toContain('У номера може бути лише одна російська версія.');
    expect(html).toContain('href="/admin/issues/2026-11/ru/cover"');
    expect(html).not.toContain('type="file"');
  });

  it('conflict after sending (a variant added meanwhile)', () => {
    const html = renderToStaticMarkup(
      <AddVariantForm
        issueKey="2026-11"
        language="uk"
        label="№11, 2026"
        outcome={{ kind: 'conflict', details: { reason: 'language_taken', variant_id: RU } }}
      />,
    );
    expect(html).toContain('У номера може бути лише одна українська версія.');
    expect(html).toContain('href="/admin/issues/2026-11/uk/cover"');
  });

  it('validation — picture: the reason in the picker', () => {
    const html = renderToStaticMarkup(
      <AddVariantForm
        issueKey="2026-11"
        language="uk"
        label="№11, 2026"
        outcome={{ kind: 'invalid', fields: [], covers: [{ reason: 'side_too_long' }], tooLarge: false }}
      />,
    );
    expect(html).toContain('Довша сторона більше 6 000 px');
    expect(html).toContain('aria-invalid="true"');
  });

  it.each([
    ['a key that does not parse', '2026-7', 'uk'],
    ['an unknown language', '2026-11', 'en'],
    ['an Issue that does not exist', '2026-12', 'uk'],
  ])('page not found for %s', async (_n, key, lang) => {
    expect(await caught(AddVariantPage(params(key, lang)))).toMatchObject({ notFound: true });
  });

  it('redirects to sign-in without a session', async () => {
    state.signedIn = false;
    expect(await caught(AddVariantPage(params('2026-11', 'uk')))).toMatchObject({
      url: '/admin/sign-in?next=/admin/issues/2026-11/uk/add',
    });
  });
});

describe('a picture-only refusal is announced where the focus lands (AC-03, review R4)', () => {
  const pictureOnly = {
    kind: 'invalid' as const,
    fields: [],
    covers: [{ reason: 'side_too_short' as const }],
    tooLarge: false,
  };
  // The focus target (FocusOnAnswer, tabindex=-1) must hold an alert with the reason, not stay empty and hidden.
  const focusTargetAlert = (html: string) =>
    html.match(/<div[^>]*tabindex="-1"[^>]*>(?:(?!<\/div>).)*?<div[^>]*role="alert"[^>]*>(.*?)<\/div>/s)?.[1] ?? '';

  it('SCR-03 add variant', () => {
    const html = renderToStaticMarkup(
      <AddVariantForm issueKey="2026-11" language="uk" label="№11, 2026" outcome={pictureOnly} />,
    );
    expect(focusTargetAlert(html)).toContain('Довша сторона менше 600 px');
  });

  it('SCR-04 replace Cover', () => {
    const html = renderToStaticMarkup(
      <ReplaceCoverForm
        variantId={RU}
        issueKey="2026-11"
        language="ru"
        label="№11, 2026"
        coverVersion="v7"
        stateText="Ще без статей"
        published={false}
        outcome={pictureOnly}
      />,
    );
    expect(focusTargetAlert(html)).toContain('Довша сторона менше 600 px');
  });
});

describe('SCR-04 replace Cover (AC-03, AC-08)', () => {
  it('default: the current Cover and its state, the published note, «Нова обкладинка», «Замінити»', async () => {
    const html = renderToStaticMarkup(await ReplaceCoverPage(params('2026-11', 'ru')));
    expect(state.guarded).toBe('/admin/issues/2026-11/ru/cover');
    expect(html).toContain('№11, 2026 — російська версія');
    expect(html).toContain('Зараз:');
    expect(html).toContain(`src="/admin/covers/${RU}/thumb?v=v7"`);
    expect(html).toContain('Опубліковано, 78 статей');
    expect(html).toContain('Читачі побачать нову обкладинку протягом хвилини.');
    expect(html).toContain('Нова обкладинка');
    expect(html).toContain('Замінити');
  });

  it('validation — picture keeps showing the current Cover', () => {
    const html = renderToStaticMarkup(
      <ReplaceCoverForm
        variantId={RU}
        issueKey="2026-11"
        language="ru"
        label="№11, 2026"
        coverVersion="v7"
        stateText="Ще без статей"
        published={false}
        outcome={{ kind: 'invalid', fields: [], covers: [{ reason: 'unsupported_type' }], tooLarge: false }}
      />,
    );
    expect(html).toContain(`src="/admin/covers/${RU}/thumb?v=v7"`);
    expect(html).toContain('Не JPEG, PNG чи WebP');
    expect(html).not.toContain('протягом хвилини');
  });

  it('page not found for a missing variant', async () => {
    expect(await caught(ReplaceCoverPage(params('2026-11', 'uk')))).toMatchObject({ notFound: true });
  });
});
