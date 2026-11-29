'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  LANGUAGES,
  formatIssueLabel,
  isLanguage,
  parseIssueKey,
  type CoverReason,
  type Language,
} from '@/modules/issues';
import { AdminForm, uploadAction, type UploadOutcome } from '../../_components/admin-form';
import { SESSION_ENDED } from '../../_lib/session-ended';
import { ADMIN_STRINGS } from '../../_lib/strings';
import { CoverPicker, coverReasonText } from '../_components/cover-picker';
import {
  BackToList,
  FailureAlert,
  FocusOnAnswer,
  FormActions,
  PendingFieldset,
} from '../_components/form-bits';
import { listAddress } from '../_lib/list-address';

const S = ADMIN_STRINGS.createIssue;
const FORM_KEY = '/admin/issues/new';

type Created = { issue: { key: string } };
export type CreateOutcome = UploadOutcome<Created>;
type FieldName = 'year' | 'number' | 'languages';

/** What SCR-02 shows for an upload outcome (screens.md SCR-02 validation / conflict / error states). */
export function createIssueView(outcome: CreateOutcome | undefined, currentYear: number) {
  const fields: Partial<Record<FieldName, string>> = {};
  const covers: Partial<Record<Language, CoverReason>> = {};
  const summary: string[] = [];
  let failure: string | null = null;
  let conflict: { label: string; href: string } | null = null;

  if (outcome?.kind === 'invalid') {
    if (outcome.tooLarge) failure = ADMIN_STRINGS.form.tooLarge;
    for (const { field, rule } of outcome.fields) {
      const text =
        rule === 'year_range'
          ? S.rules.year_range(currentYear + 1)
          : (S.rules[rule as Exclude<keyof typeof S.rules, 'year_range'>] ?? rule);
      fields[field as FieldName] = text;
      summary.push(text);
    }
    for (const { language, reason } of outcome.covers) {
      if (!language || !isLanguage(language)) continue;
      covers[language] = reason as CoverReason;
      summary.push(`${S.cover[language]} — ${coverReasonText(reason as CoverReason)}`);
    }
  } else if (outcome?.kind === 'conflict') {
    const key =
      typeof outcome.details.holder_key === 'string' ? parseIssueKey(outcome.details.holder_key) : null;
    if (key) {
      const at = outcome.details.holder_key as string;
      conflict = { label: formatIssueLabel(key), href: `${listAddress({ year: key.year })}#${at}` };
    } else failure = ADMIN_STRINGS.form.failed;
  } else if (outcome?.kind === 'error' || outcome?.kind === 'not_found') {
    failure = ADMIN_STRINGS.form.failed;
  }
  return { fields, covers, summary, failure, conflict };
}

/** SCR-02 — the create form: fields in the form (and its draft), pictures in page state only (AC-13). */
export function CreateIssueForm({ currentYear, outcome }: { currentYear: number; outcome?: CreateOutcome }) {
  const router = useRouter();
  const [files, setFiles] = useState<Partial<Record<Language, File | null>>>({});

  const send = uploadAction<Created>({
    url: '/admin/api/issues',
    files: () => ({ cover_uk: files.uk, cover_ru: files.ru }),
  });

  async function action(previous: CreateOutcome | undefined, formData: FormData) {
    const result = await send(previous, formData);
    if (result === SESSION_ENDED) return result;
    if (result.kind === 'ok') router.push(listAddress({ done: 'created', at: result.body.issue.key }));
    if (result.kind === 'invalid') {
      // A rejected picture's picker is emptied for a new choice; the good one stays (screens.md SCR-02).
      const rejected = result.covers
        .map((c) => c.language)
        .filter((l): l is Language => !!l && isLanguage(l));
      setFiles((f) =>
        Object.fromEntries(Object.entries(f).filter(([l]) => !rejected.includes(l as Language))),
      );
    }
    return result;
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <BackToList />
      <h1 className="text-2xl font-bold">{S.heading}</h1>
      <AdminForm<CreateOutcome> action={action} formKey={FORM_KEY} className="flex flex-col gap-4">
        {(state) => {
          const view = createIssueView(state ?? outcome, currentYear);
          const invalid = (name: FieldName) =>
            view.fields[name] ? { 'aria-invalid': true, 'aria-describedby': `${name}-error` } : {};
          const message = (name: FieldName) =>
            view.fields[name] ? (
              <p id={`${name}-error`} className="text-sm text-destructive">
                {view.fields[name]}
              </p>
            ) : null;
          return (
            <>
              <FocusOnAnswer answer={state}>
                {view.summary.length > 0 && (
                  <Alert variant="destructive">
                    <p>{ADMIN_STRINGS.form.checkForm}</p>
                    <ul className="list-disc pl-5">
                      {view.summary.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </Alert>
                )}
                {view.conflict && (
                  <Alert variant="destructive">
                    <p>
                      {S.exists(view.conflict.label)}{' '}
                      <Button asChild variant="link" className="h-auto p-0">
                        <Link href={view.conflict.href}>{S.openIt}</Link>
                      </Button>
                    </p>
                  </Alert>
                )}
                <FailureAlert text={view.failure} />
              </FocusOnAnswer>

              <PendingFieldset className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="year">{S.year}</Label>
                  <Input
                    id="year"
                    name="year"
                    inputMode="numeric"
                    defaultValue={String(currentYear)}
                    {...invalid('year')}
                  />
                  {message('year')}
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="number">{S.number}</Label>
                  <Input id="number" name="number" {...invalid('number')} />
                  <p className="text-sm text-muted-foreground">{S.numberHint}</p>
                  {message('number')}
                </div>
                <fieldset className="flex flex-col gap-3" {...invalid('languages')}>
                  <legend className="mb-2 text-sm font-medium">{S.languages}</legend>
                  {LANGUAGES.map((language) => (
                    <div key={language} className="group flex flex-col gap-2">
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="languages[]" value={language} className="size-4" />
                        {S.languageName[language]}
                      </label>
                      {/* Shown by CSS while ticked, so a restored draft shows its pickers too. */}
                      <div className="hidden pl-6 group-has-[:checked]:block">
                        <CoverPicker
                          id={`cover-${language}`}
                          label={S.cover[language]}
                          file={files[language] ?? null}
                          error={view.covers[language] ?? null}
                          answer={state}
                          onChange={(file) => setFiles((f) => ({ ...f, [language]: file }))}
                        />
                      </div>
                    </div>
                  ))}
                  {message('languages')}
                </fieldset>
                <p className="text-sm text-muted-foreground">{ADMIN_STRINGS.form.coverRules}</p>
                <FormActions label={S.submit} pendingLabel={S.pending} cancelHref="/admin/issues" />
              </PendingFieldset>
            </>
          );
        }}
      </AdminForm>
    </div>
  );
}
