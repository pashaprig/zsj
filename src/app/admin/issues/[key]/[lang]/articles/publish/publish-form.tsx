'use client';

import { AdminForm } from '../../../../../_components/admin-form';
import { ADMIN_STRINGS } from '../../../../../_lib/strings';
import { FormActions } from '../../../../_components/form-bits';
import { publishVariant } from '../actions';

/**
 * SCR-11's form: AdminForm around the publishVariant server action. The hidden `version` is the one the page
 * checked, so exactly the confirmed preview is published; `formKey` is SCR-08's address, where a session that
 * ended returns (screens.md SCR-12).
 */
export function PublishForm({
  variantId,
  version,
  issueKey,
  language,
}: {
  variantId: string;
  version: string;
  issueKey: string;
  language: 'uk' | 'ru';
}) {
  const S = ADMIN_STRINGS.articles.publish;
  const base = `/admin/issues/${issueKey}/${language}/articles`;
  return (
    <AdminForm action={publishVariant} formKey={base} className="flex flex-col gap-4">
      {() => (
        <>
          <input type="hidden" name="variantId" value={variantId} />
          <input type="hidden" name="version" value={version} />
          <input type="hidden" name="issueKey" value={issueKey} />
          <input type="hidden" name="lang" value={language} />
          <FormActions label={S.confirm} pendingLabel={S.publishing} cancelHref={base} />
        </>
      )}
    </AdminForm>
  );
}
