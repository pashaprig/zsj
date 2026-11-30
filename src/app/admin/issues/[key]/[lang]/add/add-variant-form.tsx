'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { Language } from '@/modules/issues';
import { AdminForm, uploadAction, type UploadOutcome } from '../../../../_components/admin-form';
import { SESSION_ENDED } from '../../../../_lib/session-ended';
import { ADMIN_STRINGS } from '../../../../_lib/strings';
import { CoverPicker, coverReasonText } from '../../../_components/cover-picker';
import { BackToList, FailureAlert, FocusOnAnswer, FormActions, PendingFieldset } from '../../../_components/form-bits';
import { listAddress } from '../../../_lib/list-address';
import { singleCoverView } from '../single-cover-view';

const S = ADMIN_STRINGS.variantForm;
type Outcome = UploadOutcome<unknown>;

/** «Only one variant per language» with the way to replace that variant's Cover instead (AC-06). */
export function LanguageTaken({ issueKey, language }: { issueKey: string; language: Language }) {
  return (
    <Alert variant="destructive">
      <p>
        {S.taken(language)}{' '}
        <Button asChild variant="link" className="h-auto p-0">
          <Link href={`/admin/issues/${issueKey}/${language}/cover`}>{S.replaceItsCover}</Link>
        </Button>
      </p>
    </Alert>
  );
}

/** SCR-03 — add the other Language variant with its Cover (sad.md flow 4, AC-03, AC-05, AC-06, AC-13). */
export function AddVariantForm({
  issueKey,
  language,
  label,
  outcome,
}: {
  issueKey: string;
  language: Language;
  label: string;
  outcome?: Outcome;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const back = listAddress({ at: issueKey });
  const send = uploadAction({
    url: `/admin/api/issues/${issueKey}/variants/${language}`,
    files: () => ({ cover: file }),
  });

  async function action(previous: Outcome | undefined, formData: FormData) {
    const result = await send(previous, formData);
    if (result === SESSION_ENDED) return result;
    if (result.kind === 'ok') router.push(listAddress({ done: 'added', at: issueKey, lang: language }));
    if (result.kind === 'not_found') router.push(listAddress({ error: 'issue_gone' }));
    if (result.kind === 'invalid' && result.covers.length > 0) setFile(null);
    return result;
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <BackToList href={back} />
      <h1 className="text-2xl font-bold">{S.heading(label, language)}</h1>
      <AdminForm<Outcome>
        action={action}
        formKey={`/admin/issues/${issueKey}/${language}/add`}
        className="flex flex-col gap-4"
      >
        {(state) => {
          const view = singleCoverView(state ?? outcome);
          return (
            <>
              <FocusOnAnswer answer={state}>
                {view.takenVariantId && <LanguageTaken issueKey={issueKey} language={language} />}
                <FailureAlert text={view.failure} />
                {/* The picture's reason also here, where the focus lands, so it is announced (review R4). */}
                <FailureAlert text={view.cover && coverReasonText(view.cover)} />
              </FocusOnAnswer>
              <PendingFieldset className="flex flex-col gap-4">
                <CoverPicker
                  id="cover"
                  label={S.cover}
                  file={file}
                  error={view.cover}
                  answer={state}
                  onChange={setFile}
                />
                <p className="text-sm text-muted-foreground">{ADMIN_STRINGS.form.coverRules}</p>
                <FormActions label={S.add} pendingLabel={S.adding} cancelHref={back} />
              </PendingFieldset>
            </>
          );
        }}
      </AdminForm>
    </div>
  );
}
