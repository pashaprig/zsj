import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ signedIn: true }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../../_lib/guard', () => ({
  requireAdminPage: async (path: string) => {
    if (!state.signedIn)
      throw Object.assign(new Error('NEXT_REDIRECT'), { url: `/admin/sign-in?next=${path}` });
    return { signedInAt: new Date(0), expiresAt: new Date(1) };
  },
}));

import { CreateIssueForm, createIssueView } from './create-issue-form';
import NewIssuePage from './page';

const render = (outcome?: Parameters<typeof CreateIssueForm>[0]['outcome']) =>
  renderToStaticMarkup(<CreateIssueForm currentYear={2026} outcome={outcome} />);

beforeEach(() => {
  state.signedIn = true;
});

describe('createIssueView — what the form shows for an upload outcome', () => {
  it('maps field rules and pictures, keeping the good picture (AC-02, AC-03)', () => {
    const view = createIssueView(
      {
        kind: 'invalid',
        fields: [
          { field: 'number', rule: 'number_format' },
          { field: 'year', rule: 'year_range' },
        ],
        covers: [{ language: 'uk', reason: 'side_too_short' }],
        tooLarge: false,
      },
      2026,
    );
    expect(view.fields).toEqual({
      number: 'Номер — ціле від 1 до 24 або два послідовні, напр. 7–8',
      year: 'Рік — від 2002 до 2027',
    });
    expect(view.covers).toEqual({ uk: 'side_too_short' });
    expect(view.summary).toEqual([
      'Номер — ціле від 1 до 24 або два послідовні, напр. 7–8',
      'Рік — від 2002 до 2027',
      'Обкладинка (укр.) — Довша сторона менше 600 px',
    ]);
  });

  it('names the holder on a conflict (AC-04)', () => {
    expect(
      createIssueView(
        { kind: 'conflict', details: { reason: 'issue_exists', holder_key: '2026-07-08' } },
        2026,
      ),
    ).toMatchObject({ conflict: { label: '№7–8, 2026', href: '/admin/issues?year=2026#2026-07-08' } });
  });

  it('shows one failure message for a network error, a 500 or a too-large body', () => {
    expect(createIssueView({ kind: 'error' }, 2026).failure).toBe('Не вдалося зберегти. Спробуйте ще раз.');
    expect(createIssueView({ kind: 'invalid', fields: [], covers: [], tooLarge: true }, 2026).failure).toBe(
      'Файли завеликі',
    );
    expect(createIssueView(undefined, 2026)).toMatchObject({ failure: null, conflict: null, summary: [] });
  });
});

describe('SCR-02 create Issue form', () => {
  it('default: year prefilled, number with its hint, two language checkboxes, «Створити» / «Скасувати»', () => {
    const html = render();
    expect(html).toContain('Новий номер');
    expect(html).toContain('name="year"');
    expect(html).toContain('value="2026"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('11 або 7–8 для подвійного');
    expect(html).toContain('name="languages[]" value="uk"');
    expect(html).toContain('name="languages[]" value="ru"');
    expect(html).not.toMatch(/name="languages\[\]" value="uk"[^>]*checked/);
    expect(html).toContain('Створити');
    expect(html).toContain('href="/admin/issues"');
  });

  it('validation — fields: messages under the fields with aria-invalid, a summary alert at the top', () => {
    const html = render({
      kind: 'invalid',
      fields: [{ field: 'number', rule: 'number_format' }],
      covers: [{ language: 'ru', reason: 'cover_required' }],
      tooLarge: false,
    });
    expect(html).toContain('Перевірте форму:');
    expect(html).toMatch(/<input[^>]*id="number"[^>]*aria-invalid="true"/);
    expect(html).toContain('aria-describedby="number-error"');
    expect(html).toContain('Обкладинка (рос.) — Оберіть обкладинку');
    expect(html).toContain('id="cover-ru-error"');
  });

  it('conflict: «Номер №7–8, 2026 вже існує.» with «Відкрити його»', () => {
    const html = render({ kind: 'conflict', details: { reason: 'issue_exists', holder_key: '2026-07-08' } });
    expect(html).toContain('Номер №7–8, 2026 вже існує.');
    expect(html).toContain('href="/admin/issues?year=2026#2026-07-08"');
  });

  it('error: the failure alert', () => {
    expect(render({ kind: 'error' })).toContain('Не вдалося зберегти. Спробуйте ще раз.');
  });

  it('the page is guarded and renders the form', async () => {
    const html = renderToStaticMarkup(await NewIssuePage());
    expect(html).toContain('Новий номер');
    state.signedIn = false;
    await expect(NewIssuePage()).rejects.toMatchObject({ url: '/admin/sign-in?next=/admin/issues/new' });
  });
});
