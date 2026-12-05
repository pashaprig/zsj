'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { ADMIN_STRINGS } from '../_lib/strings';
import { SESSION_ENDED, type SessionEnded } from '../_lib/session-ended';

/**
 * AdminForm (sad.md §4 choice 3, screens.md SCR-03): every Admin form that writes is built on it.
 * When its action answers SESSION_ENDED, the typed fields — never a file or a password — go to the
 * tab's sessionStorage and the Admin goes to sign-in; after signing in, the same form is refilled
 * once and says so. Nothing is resent automatically, and nothing is kept on the server.
 */

/** [name, value] pairs in form order; repeated names (checkboxes) appear once per value. */
export type Draft = [string, string][];

export type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

type DraftField = {
  name: string;
  type: string;
  value: string;
  checked?: boolean;
  options?: ArrayLike<{ value: string; selected: boolean }>;
};
export type DraftForm = { elements: ArrayLike<unknown> & Iterable<unknown> };

const fieldsOf = (form: DraftForm): DraftField[] =>
  Array.from(form.elements as Iterable<DraftField>).filter(
    (f) => typeof f?.name === 'string' && f.name !== '',
  );

export const draftKey = (formKey: string) => `admin-form-draft:${formKey}`;

export const signInAddressFor = (formKey: string) =>
  `/admin/sign-in?next=${encodeURIComponent(formKey)}&expired=1`;

/** Any file field — also one with no name, like the CoverPicker's, which keeps its picture in page state. */
export const hasFileField = (form: DraftForm) =>
  Array.from(form.elements as Iterable<DraftField>).some((f) => f?.type === 'file');

/** The typed fields of a send: strings only (never a file) and never a password field. */
function draftOf(formData: FormData, form: DraftForm): Draft {
  const secret = new Set(
    fieldsOf(form)
      .filter((f) => f.type === 'password')
      .map((f) => f.name),
  );
  const draft: Draft = [];
  for (const [name, value] of formData.entries()) {
    if (typeof value === 'string' && !secret.has(name)) draft.push([name, value]);
  }
  return draft;
}

const accepted = (result: unknown) =>
  typeof result === 'object' &&
  result !== null &&
  ((result as { kind?: unknown }).kind === 'ok' || (result as { ok?: unknown }).ok === true);

/**
 * React resets a form's fields once its action returns, whatever the answer. After a refusal or a failure the
 * Admin must find what they typed (AC-02), so the sent fields are put back — never a file or a password.
 */
export function refillAfterAnswer(form: DraftForm, formData: FormData, result: unknown): void {
  if (result === undefined || result === SESSION_ENDED || accepted(result)) return;
  applyDraft(form, draftOf(formData, form));
}

/** On SESSION_ENDED: keep the draft (best effort) and go to sign-in. Returns whether it handled the result. */
export function handleActionResult(
  result: unknown,
  ctx: {
    formData: FormData;
    form: DraftForm;
    formKey: string;
    storage: DraftStorage | undefined;
    navigate: (url: string) => void;
  },
): boolean {
  if (result !== SESSION_ENDED) return false;
  const draft = draftOf(ctx.formData, ctx.form);
  try {
    ctx.storage?.setItem(draftKey(ctx.formKey), JSON.stringify(draft));
  } catch {
    // Storage unavailable (private mode, quota): the Admin retypes — never block the sign-in.
  }
  ctx.navigate(signInAddressFor(ctx.formKey));
  return true;
}

/** Read and delete this form's draft — it is shown once. */
export function takeDraft(storage: DraftStorage | undefined, formKey: string): Draft | null {
  try {
    const raw = storage?.getItem(draftKey(formKey));
    if (raw == null) return null;
    storage?.removeItem(draftKey(formKey));
    const parsed: unknown = JSON.parse(raw);
    const valid =
      Array.isArray(parsed) &&
      parsed.every((p) => Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === 'string'));
    return valid ? (parsed as Draft) : null;
  } catch {
    return null;
  }
}

/**
 * Refill every field from the draft; file and password fields stay empty. Hidden fields belong to the page the
 * server rendered (e.g. the delete page's `lastVariant`), never to the draft — refilling one would bring back a
 * stale value the Admin never typed (review 2026-11-29 R1).
 */
export function applyDraft(form: DraftForm, draft: Draft): void {
  const remaining = new Map<string, string[]>();
  for (const [name, value] of draft) remaining.set(name, [...(remaining.get(name) ?? []), value]);
  for (const field of fieldsOf(form)) {
    const values = remaining.get(field.name) ?? [];
    if (field.type === 'file' || field.type === 'password' || field.type === 'hidden') continue;
    if (field.type === 'checkbox' || field.type === 'radio') {
      field.checked = values.includes(field.value);
    } else if (field.options && field.type.startsWith('select')) {
      for (const option of Array.from(field.options)) option.selected = values.includes(option.value);
    } else if (values.length > 0) {
      field.value = values.shift()!;
    }
  }
}

/** What an upload route answered, in the shape the forms show (openapi createIssue / addVariant / replaceCover). */
export type UploadOutcome<T> =
  | { kind: 'ok'; body: T }
  | {
      kind: 'invalid';
      fields: { field: string; rule: string }[];
      covers: { language?: string; reason: string }[];
      tooLarge: boolean;
    }
  | { kind: 'conflict'; details: Record<string, unknown> }
  | { kind: 'not_found' }
  /** A network failure or a 500: the fields and pictures stay in the page. */
  | { kind: 'error' };

type ErrorBody = { error?: { details?: Record<string, unknown> } };

/**
 * An AdminForm action that sends to an upload route with fetch (ADR-0005): the typed fields from the
 * form plus the pictures the page holds in state. A 401 counts as SESSION_ENDED, so AdminForm keeps the
 * typed fields — never a file — and goes to sign-in (AC-13).
 */
export function uploadAction<T>(opts: {
  url: string;
  method?: 'POST' | 'PUT';
  /** Pictures by form name; null or undefined → not sent. */
  files: () => Record<string, File | null | undefined>;
  fetcher?: typeof fetch;
}) {
  return async (
    _previous: UploadOutcome<T> | undefined,
    formData: FormData,
  ): Promise<UploadOutcome<T> | SessionEnded> => {
    const body = new FormData();
    const pictures = opts.files();
    for (const [name, value] of formData.entries()) if (!(name in pictures)) body.append(name, value);
    for (const [name, file] of Object.entries(pictures)) if (file) body.set(name, file);

    let res: Response;
    try {
      res = await (opts.fetcher ?? fetch)(opts.url, { method: opts.method ?? 'POST', body });
    } catch {
      return { kind: 'error' };
    }
    if (res.status === 401) return SESSION_ENDED;
    const json = (await res.json().catch(() => ({}))) as unknown;
    if (res.ok) return { kind: 'ok', body: json as T };
    const details = (json as ErrorBody).error?.details ?? {};
    if (res.status === 400) {
      return {
        kind: 'invalid',
        fields: (details.fields as { field: string; rule: string }[] | undefined) ?? [],
        covers: (details.covers as { language?: string; reason: string }[] | undefined) ?? [],
        tooLarge: details.body === 'body_too_large',
      };
    }
    if (res.status === 409) return { kind: 'conflict', details };
    if (res.status === 404) return { kind: 'not_found' };
    return { kind: 'error' };
  };
}

export function AdminFormNotice({ restored, hasFile }: { restored: boolean; hasFile: boolean }) {
  if (!restored) return null;
  const S = ADMIN_STRINGS.form;
  return <Alert>{hasFile ? `${S.restored} ${S.chooseFileAgain}` : S.restored}</Alert>;
}

function sessionStorageOrUndefined(): DraftStorage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

type AdminFormProps<T> = {
  action: (previous: T | undefined, formData: FormData) => Promise<T | SessionEnded>;
  /** The form's address — the draft key and the sign-in return target. */
  formKey: string;
  children: React.ReactNode | ((state: T | undefined) => React.ReactNode);
  className?: string;
  /** Lets fields outside the form's element belong to it (`form="<id>"`). */
  id?: string;
};

export function AdminForm<T>({ action, formKey, children, className, id }: AdminFormProps<T>) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [notice, setNotice] = useState({ restored: false, hasFile: false });
  const sent = useRef<FormData | null>(null);

  const [state, formAction] = useActionState(async (previous: T | undefined, formData: FormData) => {
    sent.current = formData;
    const result = await action(previous, formData);
    const form = formRef.current;
    if (
      form &&
      handleActionResult(result, {
        formData,
        form,
        formKey,
        storage: sessionStorageOrUndefined(),
        navigate: router.push,
      })
    ) {
      return previous;
    }
    return result === SESSION_ENDED ? previous : result;
  }, undefined);

  // Runs after React's form reset has committed: put back what the Admin sent unless it was accepted.
  useEffect(() => {
    const form = formRef.current;
    if (form && sent.current) refillAfterAnswer(form, sent.current, state);
  }, [state]);

  useEffect(() => {
    const form = formRef.current;
    const draft = takeDraft(sessionStorageOrUndefined(), formKey);
    if (!form || !draft) return;
    applyDraft(form, draft);
    // Restoring a browser-tab draft is a one-time sync from an external store into the form.
    setNotice({ restored: true, hasFile: hasFileField(form) });
  }, [formKey]);

  return (
    <form ref={formRef} id={id} action={formAction} className={className}>
      <AdminFormNotice {...notice} />
      {typeof children === 'function' ? children(state) : children}
    </form>
  );
}
