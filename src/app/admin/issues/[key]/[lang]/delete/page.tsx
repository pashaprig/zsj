import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { otherLanguage } from '@/modules/issues';
import { requireAdminPage } from '../../../../_lib/guard';
import { ADMIN_STRINGS } from '../../../../_lib/strings';
import { BackToList } from '../../../_components/form-bits';
import { listAddress } from '../../../_lib/list-address';
import { findIssueRow } from '../find-variant';
import { DeleteForm } from './delete-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: ADMIN_STRINGS.deleteVariant.title };

type Props = { params: Promise<{ key: string; lang: string }> };

/** SCR-05 — a confirmation page of its own; «back» in the browser is a cancel (AC-09, AC-10). */
export default async function DeleteVariantPage({ params }: Props) {
  await requireAdminPage(`/admin/issues/${(await params).key}/${(await params).lang}/delete`);
  const { key, lang } = await params;
  const { row, language, variant } = await findIssueRow(key, lang);
  if (variant.state === 'none') notFound();

  const S = ADMIN_STRINGS.deleteVariant;
  const I = ADMIN_STRINGS.issues;
  const back = listAddress({ at: row.key });

  if (variant.state === 'published') {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-4">
        <BackToList href={back} />
        <Alert variant="destructive">{I.error.variant_published}</Alert>
        <Button asChild variant="outline" className="self-start">
          <Link href={back}>{S.toList}</Link>
        </Button>
      </div>
    );
  }

  const other = otherLanguage(language);
  const lastVariant = row.variants[other].state === 'none';
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <BackToList href={back} />
      <h1 className="text-2xl font-bold">
        {lastVariant ? S.issueQuestion(row.label) : S.variantQuestion(I.languageVariant[language], row.label)}
      </h1>
      {lastVariant ? <Alert variant="destructive">{S.lastVariant}</Alert> : <p>{S.oneOfTwo(other)}</p>}
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- a guarded, never-cached Admin route */}
        <img
          src={`/admin/covers/${variant.variantId}/thumb?v=${variant.coverVersion}`}
          alt={I.coverMissing}
          width={80}
          height={112}
          className="h-28 w-20 rounded border bg-muted object-cover text-xs"
        />
        <span className="text-sm">
          {I.languageShort[language]} · {I.noArticles}
        </span>
      </div>
      <DeleteForm
        variantId={variant.variantId}
        issueKey={row.key}
        language={language}
        lastVariant={lastVariant}
      />
    </div>
  );
}
