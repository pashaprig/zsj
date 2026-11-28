import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SESSION_ENDED } from '../_lib/session-ended';
import {
  AdminFormNotice,
  applyDraft,
  draftKey,
  handleActionResult,
  hasFileField,
  signInAddressFor,
  takeDraft,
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
    { name: 'kind', type: 'select-one', value: '', options: [{ value: 'single', selected: true }, { value: 'double', selected: false }] },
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
    const handled = handleActionResult(SESSION_ENDED, { formData: submitted(), form: issueForm(), formKey: FORM_KEY, storage, navigate });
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
    expect(handleActionResult({ ok: true }, { formData: submitted(), form: issueForm(), formKey: FORM_KEY, storage, navigate })).toBe(false);
    expect(storage.data.size).toBe(0);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('still goes to sign-in when storage fails', () => {
    const navigate = vi.fn();
    expect(() =>
      handleActionResult(SESSION_ENDED, { formData: submitted(), form: issueForm(), formKey: FORM_KEY, storage: brokenStorage, navigate }),
    ).not.toThrow();
    expect(navigate).toHaveBeenCalledWith(signInAddressFor(FORM_KEY));
  });
});

describe('AdminForm — restore after sign-in (AC-09)', () => {
  it('refills text, number, checkboxes, select and textarea, leaves the file empty and deletes the draft', () => {
    const storage = fakeStorage();
    handleActionResult(SESSION_ENDED, { formData: submitted(), form: issueForm(), formKey: FORM_KEY, storage, navigate: () => {} });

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
    handleActionResult(SESSION_ENDED, { formData: fd, form: issueForm(), formKey: FORM_KEY, storage, navigate: () => {} });
    const fresh = issueForm();
    fresh.fields[2]!.checked = true;
    applyDraft(fresh, takeDraft(storage, FORM_KEY)!);
    expect(fresh.fields.filter((f) => f.name === 'lang').map((f) => f.checked)).toEqual([false, true]);
  });

  it('ignores a draft saved for another form address', () => {
    const storage = fakeStorage();
    handleActionResult(SESSION_ENDED, { formData: submitted(), form: issueForm(), formKey: '/admin/other', storage, navigate: () => {} });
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
