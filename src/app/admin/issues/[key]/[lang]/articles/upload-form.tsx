'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormStatus } from 'react-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Language } from '@/modules/issues';
import { AdminForm } from '../../../../_components/admin-form';
import { SESSION_ENDED, type SessionEnded } from '../../../../_lib/session-ended';
import { ADMIN_STRINGS } from '../../../../_lib/strings';
import { FocusOnAnswer, FormActions, PendingFieldset } from '../../../_components/form-bits';
import { listAddress } from '../../../_lib/list-address';

const S = ADMIN_STRINGS.articles;
const MAX_BYTES = 10 * 1024 * 1024;

export type UploadReason = keyof typeof S.reasons;
export type UploadAnswer =
  | { kind: 'refused'; reason: UploadReason; format?: string }
  | { kind: 'error' }
  | { kind: 'not_found' }
  | { kind: 'ok' };

const REASONS = Object.keys(S.reasons);
const refused = (reason: UploadReason, format?: string): UploadAnswer => ({
  kind: 'refused',
  reason,
  ...(format ? { format } : {}),
});

/** The refusal in a 400 answer's details, or null when the body is something else (malformed, unknown). */
function refusalOf(body: unknown): UploadAnswer | null {
  const file = (body as { error?: { details?: { file?: { reason?: unknown; format?: unknown } } } } | null)?.error
    ?.details?.file;
  if (typeof file?.reason !== 'string' || !REASONS.includes(file.reason)) return null;
  return refused(file.reason as UploadReason, typeof file.format === 'string' ? file.format : undefined);
}

function PendingNote() {
  const { pending } = useFormStatus();
  return pending ? (
    <p role="status" className="text-sm text-muted-foreground">
      {S.wait}
    </p>
  ) : null;
}

/** SCR-08's form: AdminForm around a fetch to the guarded upload route, addressed by the variant id. */
export function UploadForm({
  variantId,
  issueKey,
  language,
  publishedCount,
}: {
  variantId: string;
  issueKey: string;
  language: Language;
  /** The Issue label, for callers that show it; the form itself needs only the ids. */
  label?: string;
  publishedCount: number | null;
}) {
  const router = useRouter();
  const back = listAddress({ at: issueKey });

  async function action(_previous: UploadAnswer | undefined, formData: FormData): Promise<UploadAnswer | SessionEnded> {
    const file = formData.get('file');
    if (!(file instanceof File) || file.size === 0) return refused('file_required');
    if (file.size > MAX_BYTES) return refused('file_too_large');
    const body = new FormData();
    body.set('file', file);
    let response: Response;
    try {
      response = await fetch(`/admin/api/variants/${variantId}/articles`, { method: 'POST', body });
    } catch {
      return { kind: 'error' };
    }
    if (response.status === 401) return SESSION_ENDED;
    if (response.status === 404) return { kind: 'not_found' };
    if (response.status === 200) {
      router.refresh();
      return { kind: 'ok' };
    }
    if (response.status === 400) {
      const refusal = refusalOf(await response.json().catch(() => null));
      if (refusal) return refusal;
    }
    return { kind: 'error' };
  }

  return (
    <AdminForm<UploadAnswer>
      action={action}
      formKey={`/admin/issues/${issueKey}/${language}/articles`}
      className="flex flex-col gap-4"
    >
      {(state) =>
        state?.kind === 'not_found' ? (
          <>
            <Alert variant="destructive">{S.noVariant}</Alert>
            <Button asChild variant="link" className="self-start px-0">
              <Link href={back}>{S.toList}</Link>
            </Button>
          </>
        ) : (
          <>
            <FocusOnAnswer answer={state}>
              {state?.kind === 'refused' && <Alert variant="destructive">{S.reasons[state.reason]}</Alert>}
              {state?.kind === 'error' && <Alert variant="destructive">{S.failed}</Alert>}
            </FocusOnAnswer>
            {publishedCount !== null && <Alert variant="destructive">{S.replaceWarning(publishedCount)}</Alert>}
            <PendingFieldset className="flex flex-col gap-2">
              <Label htmlFor="articles-file">{S.file}</Label>
              <Input id="articles-file" name="file" type="file" accept=".docx" />
              <p className="text-sm text-muted-foreground">{S.hint}</p>
            </PendingFieldset>
            <FormActions label={S.upload} pendingLabel={S.reading} cancelHref={back} />
            <PendingNote />
          </>
        )
      }
    </AdminForm>
  );
}
