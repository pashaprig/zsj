'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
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

/**
 * SCR-04 — replace a variant's Cover (sad.md flow 3, AC-03, AC-08, AC-13). The page resolved the variant id
 * on the server, so a stale tab never touches a recreated variant; any refusal keeps the current Cover.
 */
export function ReplaceCoverForm({
  variantId,
  issueKey,
  language,
  label,
  coverVersion,
  stateText,
  published,
  outcome,
}: {
  variantId: string;
  issueKey: string;
  language: Language;
  label: string;
  coverVersion: string;
  stateText: string;
  published: boolean;
  outcome?: Outcome;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const back = listAddress({ at: issueKey });
  const send = uploadAction({
    url: `/admin/api/variants/${variantId}/cover`,
    method: 'PUT',
    files: () => ({ cover: file }),
  });

  async function action(previous: Outcome | undefined, formData: FormData) {
    const result = await send(previous, formData);
    if (result === SESSION_ENDED) return result;
    if (result.kind === 'ok') router.push(listAddress({ done: 'replaced', at: issueKey }));
    if (result.kind === 'not_found') router.push(listAddress({ error: 'variant_gone' }));
    if (result.kind === 'invalid' && result.covers.length > 0) setFile(null);
    return result;
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <BackToList href={back} />
      <h1 className="text-2xl font-bold">{S.heading(label, language)}</h1>
      <div className="flex items-start gap-3">
        <span className="text-sm font-medium">{S.now}</span>
        {/* eslint-disable-next-line @next/next/no-img-element -- a guarded, never-cached Admin route */}
        <img
          src={`/admin/covers/${variantId}/thumb?v=${coverVersion}`}
          alt={ADMIN_STRINGS.issues.coverMissing}
          width={80}
          height={112}
          className="h-28 w-20 rounded border bg-muted object-cover text-xs"
        />
        <span className="text-sm">{stateText}</span>
      </div>
      {published && <p className="text-sm text-muted-foreground">{S.publishedNote}</p>}
      <AdminForm<Outcome>
        action={action}
        formKey={`/admin/issues/${issueKey}/${language}/cover`}
        className="flex flex-col gap-4"
      >
        {(state) => {
          const view = singleCoverView(state ?? outcome);
          return (
            <>
              <FocusOnAnswer answer={state}>
                <FailureAlert text={view.failure} />
                {/* The picture's reason also here, where the focus lands, so it is announced (review R4). */}
                <FailureAlert text={view.cover && coverReasonText(view.cover)} />
              </FocusOnAnswer>
              <PendingFieldset className="flex flex-col gap-4">
                <CoverPicker
                  id="cover"
                  label={S.newCover}
                  file={file}
                  error={view.cover}
                  answer={state}
                  onChange={setFile}
                />
                <p className="text-sm text-muted-foreground">{ADMIN_STRINGS.form.coverRules}</p>
                <FormActions label={S.replace} pendingLabel={S.replacing} cancelHref={back} />
              </PendingFieldset>
            </>
          );
        }}
      </AdminForm>
    </div>
  );
}
