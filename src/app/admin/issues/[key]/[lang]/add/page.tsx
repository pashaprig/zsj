import type { Metadata } from 'next';
import { requireAdminPage } from '../../../../_lib/guard';
import { ADMIN_STRINGS } from '../../../../_lib/strings';
import { BackToList } from '../../../_components/form-bits';
import { listAddress } from '../../../_lib/list-address';
import { findIssueRow } from '../find-variant';
import { AddVariantForm, LanguageTaken } from './add-variant-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: ADMIN_STRINGS.variantForm.addTitle };

type Props = { params: Promise<{ key: string; lang: string }> };

/** SCR-03 — opened for a taken language it shows the conflict state, without a picker (AC-06). */
export default async function AddVariantPage({ params }: Props) {
  await requireAdminPage(`/admin/issues/${(await params).key}/${(await params).lang}/add`);
  const { key, lang } = await params;
  const { row, language, variant } = await findIssueRow(key, lang);

  if (variant.state !== 'none') {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-4">
        <BackToList href={listAddress({ at: row.key })} />
        <h1 className="text-2xl font-bold">{ADMIN_STRINGS.variantForm.heading(row.label, language)}</h1>
        <LanguageTaken issueKey={row.key} language={language} />
      </div>
    );
  }
  return <AddVariantForm issueKey={row.key} language={language} label={row.label} />;
}
