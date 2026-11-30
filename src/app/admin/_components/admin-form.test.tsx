import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SESSION_ENDED } from '../_lib/session-ended';
import {
  AdminFormNotice,
  applyDraft,
  draftKey,
  handleActionResult,
  hasFileField,
  refillAfterAnswer,
  signInAddressFor,
  takeDraft,
  uploadAction,
  type DraftForm,
  type DraftStorage,
} from './admin-form';

/** A stand-in for HTMLFormElement.elements — only what the draft helpers touch. */
type Field = {
  name: string;
  type: string;
  value: string;
  checked?: boolean;
  options?: { value: string; selected: boolean }[];
  multiple?: boolean;
};

function fakeForm(fields: Field[]): DraftForm & { fields: Field[] } {
  return { fields, elements: fields as unknown as DraftForm['elements'] };
}

function fakeStorage(): DraftStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const brokenStorage: DraftStorage = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
};

const FORM_KEY = '/admin/issues/new';

function issueForm() {
  return fakeForm([
    { name: 'year', type: 'text', value: '' },
    { name: 'number', type: 'number', value: '' },
    { name: 'lang', type: 'checkbox', value: 'uk', checked: false },
    { name: 'lang', type: 'checkbox', value: 'ru', checked: false },
    {
      name: 'kind',
      type: 'select-one',
      value: '',
      options: [
        { value: 'single', selected: true },
        { value: 'double', selected: false },
      ],
    },
    { name: 'note', type: 'textarea', value: '' },
    { name: 'cover', type: 'file', value: '' },
    { name: 'confirm', type: 'password', value: '' },
  ]);
}

function submitted() {
  const fd = new FormData();
  fd.set('year', '2026');
  fd.set('number', '12');
  fd.append('lang', 'uk');
  fd.append('lang', 'ru');
  fd.set('kind', 'double');
  fd.set('note', 'Примітка');
  fd.set('cover', new File([new Uint8Array([1, 2, 3])], 'cover.jpg', { type: 'image/jpeg' }));
  fd.set('confirm', 'a typed secret');
  return fd;
}

describe('AdminForm — session_ended (AC-09)', () => {
  it('saves the typed fields without the file or password and goes to sign-in with next + expired=1', () => {
    const storage = fakeStorage();
    const navigate = vi.fn();
    const handled = handleActionResult(SESSION_ENDED, {
      formData: submitted(),
      form: issueForm(),
      formKey: FORM_KEY,
      storage,
      navigate,
    });
    expect(handled).toBe(true);
    expect(navigate).toHaveBeenCalledWith('/admin/sign-in?next=%2Fadmin%2Fissues%2Fnew&expired=1');
    const saved = storage.data.get(draftKey(FORM_KEY))!;
    expect(JSON.parse(saved)).toEqual([
      ['year', '2026'],
      ['number', '12'],
      ['lang', 'uk'],
      ['lang', 'ru'],
      ['kind', 'double'],
      ['note', 'Примітка'],
    ]);
    expect(saved).not.toContain('a typed secret');
    expect(saved).not.toContain('cover');
  });

  it('leaves a normal result alone: no draft, no navigation', () => {
    const storage = fakeStorage();
    const navigate = vi.fn();
    expect(
      handleActionResult(
        { ok: true },
        { formData: submitted(), form: issueForm(), formKey: FORM_KEY, storage, navigate },
      ),
    ).toBe(false);
    expect(storage.data.size).toBe(0);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('still goes to sign-in when storage fails', () => {
    const navigate = vi.fn();
    expect(() =>
      handleActionResult(SESSION_ENDED, {
        formData: submitted(),
        form: issueForm(),
        formKey: FORM_KEY,
        storage: brokenStorage,
        navigate,
      }),
    ).not.toThrow();
    expect(navigate).toHaveBeenCalledWith(signInAddressFor(FORM_KEY));
  });
});

describe('AdminForm — restore after sign-in (AC-09)', () => {
  it('refills text, number, checkboxes, select and textarea, leaves the file empty and deletes the draft', () => {
    const storage = fakeStorage();
    handleActionResult(SESSION_ENDED, {
      formData: submitted(),
      form: issueForm(),
      formKey: FORM_KEY,
      storage,
      navigate: () => {},
    });

    const fresh = issueForm();
    const draft = takeDraft(storage, FORM_KEY);
    expect(draft).not.toBeNull();
    applyDraft(fresh, draft!);
    const byName = (n: string) => fresh.fields.filter((f) => f.name === n);
    expect(byName('year')[0]!.value).toBe('2026');
    expect(byName('number')[0]!.value).toBe('12');
    expect(byName('lang').map((f) => f.checked)).toEqual([true, true]);
    expect(byName('kind')[0]!.options!.map((o) => o.selected)).toEqual([false, true]);
    expect(byName('note')[0]!.value).toBe('Примітка');
    expect(byName('cover')[0]!.value).toBe('');
    expect(byName('confirm')[0]!.value).toBe('');
    expect(storage.data.size).toBe(0);
    expect(takeDraft(storage, FORM_KEY)).toBeNull(); // shown once
  });

  it('unchecks a checkbox that was not submitted', () => {
    const fd = new FormData();
    fd.append('lang', 'ru');
    const storage = fakeStorage();
    handleActionResult(SESSION_ENDED, {
      formData: fd,
      form: issueForm(),
      formKey: FORM_KEY,
      storage,
      navigate: () => {},
    });
    const fresh = issueForm();
    fresh.fields[2]!.checked = true;
    applyDraft(fresh, takeDraft(storage, FORM_KEY)!);
    expect(fresh.fields.filter((f) => f.name === 'lang').map((f) => f.checked)).toEqual([false, true]);
  });

  it('ignores a draft saved for another form address', () => {
    const storage = fakeStorage();
    handleActionResult(SESSION_ENDED, {
      formData: submitted(),
      form: issueForm(),
      formKey: '/admin/other',
      storage,
      navigate: () => {},
    });
    expect(takeDraft(storage, FORM_KEY)).toBeNull();
  });

  it('returns no draft when storage fails or holds garbage', () => {
    expect(takeDraft(brokenStorage, FORM_KEY)).toBeNull();
    const storage = fakeStorage();
    storage.data.set(draftKey(FORM_KEY), '{not json');
    expect(takeDraft(storage, FORM_KEY)).toBeNull();
  });

  it('knows whether the form has a file field', () => {
    expect(hasFileField(issueForm())).toBe(true);
    expect(hasFileField(fakeForm([{ name: 'year', type: 'text', value: '' }]))).toBe(false);
  });

  it('counts a file field with no name — the CoverPicker keeps its picture in page state (AC-13)', () => {
    const form = fakeForm([
      { name: 'year', type: 'text', value: '' },
      { name: '', type: 'file', value: '' },
    ]);
    expect(hasFileField(form)).toBe(true);
  });
});

describe('AdminForm — the typed fields survive a refused send (AC-02, issue-create review F1)', () => {
  /** What React's form reset leaves after the action returns: every field back to its default. */
  function resetForm() {
    const form = issueForm();
    form.fields.find((f) => f.name === 'year')!.value = '2026';
    return form;
  }
  const sent = () => {
    const fd = new FormData();
    fd.set('year', '2019');
    fd.set('number', '7–8');
    fd.append('lang', 'ru');
    fd.set('cover', new File([new Uint8Array([1])], 'c.jpg'));
    fd.set('confirm', 'secret');
    return fd;
  };

  it.each([
    ['a field refusal', { kind: 'invalid', fields: [], covers: [], tooLarge: false }],
    ['a conflict', { kind: 'conflict', details: {} }],
    ['a failure', { kind: 'error' }],
    ['a refused delete', { ok: false, code: 'conflict' }],
  ])('puts back what was sent after %s — never a file or a password', (_n, result) => {
    const form = resetForm();
    refillAfterAnswer(form, sent(), result);
    const value = (name: string) => form.fields.find((f) => f.name === name)!;
    expect(value('year').value).toBe('2019');
    expect(value('number').value).toBe('7–8');
    expect(form.fields.filter((f) => f.name === 'lang').map((f) => f.checked)).toEqual([false, true]);
    expect(value('cover').value).toBe('');
    expect(value('confirm').value).toBe('');
  });

  describe('a hidden field belongs to the server, not to the draft (T30, review R1)', () => {
    const hiddenForm = () =>
      fakeForm([
        { name: 'variantId', type: 'hidden', value: 'v-1' },
        { name: 'lastVariant', type: 'hidden', value: '1' },
        { name: 'note', type: 'text', value: '' },
      ]);
    const hidden = (form: ReturnType<typeof hiddenForm>, name: string) =>
      form.fields.find((f) => f.name === name)!;

    it('applyDraft leaves a hidden field at its current value, whatever the draft carries', () => {
      const form = hiddenForm();
      applyDraft(form, [
        ['variantId', 'v-old'],
        ['lastVariant', '0'],
        ['note', 'typed'],
      ]);
      expect(hidden(form, 'lastVariant').value).toBe('1');
      expect(hidden(form, 'variantId').value).toBe('v-1');
      expect(hidden(form, 'note').value).toBe('typed');
    });

    it('refillAfterAnswer after issue_changed keeps the refreshed hidden value and still refills text', () => {
      const form = hiddenForm();
      const fd = new FormData();
      fd.set('variantId', 'v-1');
      fd.set('lastVariant', '0'); // what the stale page sent
      fd.set('note', 'typed');
      refillAfterAnswer(form, fd, { ok: false, code: 'conflict', reason: 'issue_changed' });
      expect(hidden(form, 'lastVariant').value).toBe('1');
      expect(hidden(form, 'note').value).toBe('typed');
    });
  });

  it.each([
    ['an accepted send', { kind: 'ok', body: {} }],
    ['an accepted delete', { ok: true, issueDeleted: false }],
    ['no answer yet', undefined],
  ])('leaves the form alone after %s', (_n, result) => {
    const form = resetForm();
    refillAfterAnswer(form, sent(), result);
    expect(form.fields.find((f) => f.name === 'year')!.value).toBe('2026');
  });
});

describe('AdminFormNotice (SCR-03 form restored)', () => {
  it('shows the exact restored alert, plus the file sentence only with a file field', () => {
    const withFile = renderToStaticMarkup(<AdminFormNotice restored hasFile />);
    expect(withFile).toContain('role="alert"');
    expect(withFile).toContain('Сесія завершилася, нічого не збережено. Перевірте дані й надішліть ще раз.');
    expect(withFile).toContain('Файл (наприклад, обкладинку) оберіть знову.');
    const noFile = renderToStaticMarkup(<AdminFormNotice restored hasFile={false} />);
    expect(noFile).toContain('Сесія завершилася, нічого не збережено.');
    expect(noFile).not.toContain('Файл');
    expect(renderToStaticMarkup(<AdminFormNotice restored={false} hasFile />)).toBe('');
  });
});

describe('uploadAction — AdminForm sending to an upload route (ADR-0005, AC-02, AC-03, AC-13)', () => {
  const picture = () => new File([new Uint8Array([1, 2, 3])], 'cover.jpg');
  const respond = (status: number, body: unknown) => async () =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('sends the typed fields plus the pictures held by the page', async () => {
    const fetcher = vi.fn(respond(201, { issue: { key: '2026-11' } }));
    const ru = picture();
    const action = uploadAction<{ issue: { key: string } }>({
      url: '/admin/api/issues',
      files: () => ({ cover_ru: ru, cover_uk: null }),
      fetcher,
    });
    const fd = new FormData();
    fd.set('year', '2026');
    fd.set('cover_ru', new File([], ''));
    expect(await action(undefined, fd)).toEqual({ kind: 'ok', body: { issue: { key: '2026-11' } } });
    const [url, init] = fetcher.mock.calls[0]! as unknown as [string, RequestInit];
    expect(url).toBe('/admin/api/issues');
    expect(init.method).toBe('POST');
    const sent = init.body as FormData;
    expect(sent.get('year')).toBe('2026');
    expect((sent.get('cover_ru') as File).size).toBe(3);
    expect(sent.has('cover_uk')).toBe(false);
  });

  it('counts a 401 as session_ended', async () => {
    const action = uploadAction({ url: '/x', method: 'PUT', files: () => ({}), fetcher: respond(401, {}) });
    expect(await action(undefined, new FormData())).toBe(SESSION_ENDED);
  });

  it('maps a 400 onto fields and pictures, and a declared oversize body', async () => {
    const details = {
      fields: [{ field: 'year', rule: 'year_range' }],
      covers: [{ language: 'ru', reason: 'unreadable' }],
    };
    const invalid = uploadAction({
      url: '/x',
      files: () => ({}),
      fetcher: respond(400, { error: { code: 'validation_error', message: 'x', details } }),
    });
    expect(await invalid(undefined, new FormData())).toEqual({
      kind: 'invalid',
      ...details,
      tooLarge: false,
    });
    const big = uploadAction({
      url: '/x',
      files: () => ({}),
      fetcher: respond(400, {
        error: { code: 'validation_error', message: 'x', details: { body: 'body_too_large' } },
      }),
    });
    expect(await big(undefined, new FormData())).toEqual({
      kind: 'invalid',
      fields: [],
      covers: [],
      tooLarge: true,
    });
  });

  it('maps 409 and 404, and reports a network failure or a 500 as an error', async () => {
    const details = { reason: 'issue_exists', holder_key: '2026-08' };
    const conflict = uploadAction({
      url: '/x',
      files: () => ({}),
      fetcher: respond(409, { error: { code: 'conflict', message: 'x', details } }),
    });
    expect(await conflict(undefined, new FormData())).toEqual({ kind: 'conflict', details });
    const gone = uploadAction({ url: '/x', files: () => ({}), fetcher: respond(404, {}) });
    expect(await gone(undefined, new FormData())).toEqual({ kind: 'not_found' });
    const down = uploadAction({
      url: '/x',
      files: () => ({}),
      fetcher: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    expect(await down(undefined, new FormData())).toEqual({ kind: 'error' });
    const crash = uploadAction({ url: '/x', files: () => ({}), fetcher: respond(500, {}) });
    expect(await crash(undefined, new FormData())).toEqual({ kind: 'error' });
  });

  it('never puts a picture into the draft kept for sign-in', () => {
    const storage = fakeStorage();
    const fd = new FormData();
    fd.set('year', '2026');
    fd.set('cover_ru', new File([new Uint8Array([1])], 'cover.jpg'));
    handleActionResult(SESSION_ENDED, {
      formData: fd,
      form: fakeForm([{ name: 'year', type: 'text', value: '2026' }]),
      formKey: '/admin/issues/new',
      storage,
      navigate: () => {},
    });
    expect(JSON.parse(storage.data.get(draftKey('/admin/issues/new'))!)).toEqual([['year', '2026']]);
  });
});

describe('AdminForm wiring — the refill runs after every answer (AC-02, review R5)', () => {
  it('calls refillAfterAnswer from an effect keyed on the action state', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const source = readFileSync(fileURLToPath(new URL('./admin-form.tsx', import.meta.url)), 'utf8');
    // React resets the form once its action returns; only an effect on `state` runs after that reset.
    const effects = [...source.matchAll(/useEffect\(\(\) => \{([\s\S]*?)\n {2}\}, \[([^\]]*)\]\);/g)];
    const refill = effects.find(([, body]) => /refillAfterAnswer\([^)]*\bstate\b[^)]*\)/.test(body!));
    expect(refill, 'no useEffect calls refillAfterAnswer(…, state)').toBeDefined();
    expect(refill![2]!.split(',').map((d) => d.trim())).toContain('state');
  });
});
