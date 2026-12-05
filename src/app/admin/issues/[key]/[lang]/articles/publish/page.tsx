import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { checkPublish } from '@/modules/ingest/server';
import { formatIssueKey, isLanguage, parseIssueKey } from '@/modules/issues';
import { listIssues } from '@/modules/issues/server';
import { requireAdminPage } from '../../../../../_lib/guard';
import { ADMIN_STRINGS } from '../../../../../_lib/strings';
import { BackToList } from '../../../../_components/form-bits';
import { PublishForm } from './publish-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: ADMIN_STRINGS.articles.publish.title };

type Props = { params: Promise<{ key: string; lang: string }> };

/** SCR-11 — what publishing will do, confirmed once on a page of its own (AC-13–AC-16). */
export default async function PublishPage({ params }: Props) {
  await requireAdminPage(`/admin/issues/${(await params).key}/${(await params).lang}/articles/publish`);
  const { key: keyText, lang } = await params;
  // The guard statement above must stay the first one (tests/admin-guard.test.ts); this second, cookie-only
  // check hands over the session whose id keys the preview.
  const session = await requireAdminPage(`/admin/issues/${keyText}/${lang}/articles/publish`);
  const parsed = parseIssueKey(keyText);
  if (!parsed || !isLanguage(lang)) notFound();

  const S = ADMIN_STRINGS.articles.publish;
  const issueKey = formatIssueKey(parsed);
  const base = `/admin/issues/${issueKey}/${lang}/articles`;
  const list = await listIssues(parsed.year);
  const row = list.openYear === parsed.year ? list.issues.find((i) => i.key === issueKey) : undefined;
  const variant = row?.variants[lang];
  if (!row || !variant || variant.state === 'none') redirect(base);

  const check = await checkPublish(variant.variantId, session.id);
  if (check.kind === 'blocked') redirect(`${base}?notice=blocked`);
  if (check.kind === 'no_preview') redirect(base);

  const lines =
    check.replaces === null
      ? [S.first(check.articles)]
      : [
          S.replaced(check.replaces, check.articles),
          ...(check.removed > 0 ? [S.removed(check.removed)] : []),
          ...(check.addressesChanged > 0 ? [S.addressesChanged(check.addressesChanged)] : []),
          S.irreversible,
        ];

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <BackToList href={base} label={S.back} />
      <h1 className="text-2xl font-bold">{S.heading(row.label, lang)}</h1>
      <Alert variant="destructive" className="flex flex-col gap-2">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Alert>
      <PublishForm variantId={variant.variantId} version={check.version} issueKey={issueKey} language={lang} />
    </div>
  );
}
