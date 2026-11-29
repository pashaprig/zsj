import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireAdminPage } from '../../../../_lib/guard';
import { ADMIN_STRINGS } from '../../../../_lib/strings';
import { findIssueRow } from '../find-variant';
import { ReplaceCoverForm } from './replace-cover-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: ADMIN_STRINGS.variantForm.coverTitle };

type Props = { params: Promise<{ key: string; lang: string }> };

/** SCR-04 — the current Cover stays until a new one is committed (AC-08). */
export default async function ReplaceCoverPage({ params }: Props) {
  await requireAdminPage(`/admin/issues/${(await params).key}/${(await params).lang}/cover`);
  const { key, lang } = await params;
  const { row, language, variant } = await findIssueRow(key, lang);
  if (variant.state === 'none') notFound();
  const S = ADMIN_STRINGS.issues;
  const published = variant.state === 'published';
  return (
    <ReplaceCoverForm
      variantId={variant.variantId}
      issueKey={row.key}
      language={language}
      label={row.label}
      coverVersion={variant.coverVersion}
      stateText={published ? S.published(variant.articleCount) : S.noArticles}
      published={published}
    />
  );
}
