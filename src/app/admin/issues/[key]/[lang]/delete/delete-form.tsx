'use client';

import { useRouter } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import type { Language } from '@/modules/issues';
import { AdminForm } from '../../../../_components/admin-form';
import { SESSION_ENDED } from '../../../../_lib/session-ended';
import { ADMIN_STRINGS } from '../../../../_lib/strings';
import { FormActions } from '../../../_components/form-bits';
import { listAddress } from '../../../_lib/list-address';
import { deleteVariantAction, type DeleteVariantResult } from './actions';

/** SCR-05's form: AdminForm around the deleteVariant server action; every result returns to the list. */
export function DeleteForm({
  variantId,
  issueKey,
  language,
  lastVariant,
}: {
  variantId: string;
  issueKey: string;
  language: Language;
  lastVariant: boolean;
}) {
  const router = useRouter();
  const S = ADMIN_STRINGS.deleteVariant;

  async function action(previous: DeleteVariantResult | undefined, formData: FormData) {
    const result = await deleteVariantAction(previous, formData);
    if (result === SESSION_ENDED) return result;
    if (!result.ok && result.code === 'conflict' && result.reason === 'issue_changed') {
      // Another tab deleted or added a variant: show the current question again, nothing was deleted.
      router.refresh();
      return result;
    }
    if (result.ok) {
      router.push(
        result.issueDeleted
          ? listAddress({ done: 'deleted_issue', at: issueKey })
          : listAddress({ done: 'deleted_variant', at: issueKey, lang: language }),
      );
    } else {
      router.push(listAddress({ error: result.code === 'conflict' ? 'variant_published' : 'variant_gone' }));
    }
    return result;
  }

  return (
    <AdminForm<DeleteVariantResult>
      action={action}
      formKey={`/admin/issues/${issueKey}/${language}/delete`}
      className="flex flex-col gap-4"
    >
      {(state) => (
        <>
          {state && !state.ok && state.code === 'conflict' && state.reason === 'issue_changed' && (
            <Alert variant="destructive">{S.changed}</Alert>
          )}
          <input type="hidden" name="variantId" value={variantId} />
          {/* What this page asked — the server refuses when it no longer holds (review F12). */}
          <input type="hidden" name="lastVariant" value={lastVariant ? '1' : '0'} />
          <FormActions
            label={lastVariant ? S.deleteIssue : S.deleteVariant}
            pendingLabel={S.deleting}
            cancelHref={listAddress({ at: issueKey })}
          />
        </>
      )}
    </AdminForm>
  );
}
