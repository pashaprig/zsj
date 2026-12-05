import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatIssueKey, isLanguage, parseIssueKey } from '@/modules/issues';
import { getPreview } from '@/modules/ingest/server';
import { listIssues } from '@/modules/issues/server';
import { requireAdminPage } from '../../../../_lib/guard';
import { ADMIN_STRINGS } from '../../../../_lib/strings';
import { BackToList } from '../../../_components/form-bits';
import { listAddress } from '../../../_lib/list-address';
import { UploadForm } from './upload-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: ADMIN_STRINGS.articles.title };

type Props = {
  params: Promise<{ key: string; lang: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** SCR-08 — upload the Word file of one Language variant (SCR-09, the preview, takes over once T21 lands). */
export default async function ArticlesPage({ params, searchParams }: Props) {
  await requireAdminPage(`/admin/issues/${(await params).key}/${(await params).lang}/articles`);
  const { key: keyText, lang } = await params;
  // The guard statement above must stay the first one (tests/admin-guard.test.ts); this second, cookie-only
  // check hands over the session whose id keys the preview.
  const session = await requireAdminPage(`/admin/issues/${keyText}/${lang}/articles`);
  const parsed = parseIssueKey(keyText);
  if (!parsed || !isLanguage(lang)) notFound();

  const S = ADMIN_STRINGS.articles;
  const issueKey = formatIssueKey(parsed);
  const list = await listIssues(parsed.year);
  const row = list.openYear === parsed.year ? list.issues.find((i) => i.key === issueKey) : undefined;
  const variant = row?.variants[lang];

  if (!row || !variant || variant.state === 'none') {
    const back = row ? listAddress({ at: row.key }) : listAddress();
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-4">
        <BackToList href={back} />
        <Alert variant="destructive">{S.noVariant}</Alert>
        <Button asChild variant="link" className="self-start px-0">
          <Link href={back}>{S.toList}</Link>
        </Button>
      </div>
    );
  }

  const back = listAddress({ at: row.key });
  const wantsNew = (await searchParams).new === '1';
  const preview = wantsNew ? null : await getPreview(variant.variantId, session.id);
  const heading = <h1 className="text-2xl font-bold">{S.heading(row.label, lang)}</h1>;

  if (preview) {
    // T21 renders the preview (SCR-09) here.
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-4">
        <BackToList href={back} />
        {heading}
        <p>{S.hasPreview}</p>
        <Button asChild variant="outline" className="self-start">
          <Link href={`/admin/issues/${row.key}/${lang}/articles?new=1`}>{S.newFile}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <BackToList href={back} />
      {heading}
      <UploadForm
        variantId={variant.variantId}
        issueKey={row.key}
        language={lang}
        label={row.label}
        publishedCount={variant.state === 'published' ? variant.articleCount : null}
      />
    </div>
  );
}
