import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { PreviewView } from '@/modules/ingest/server';
import { formatIssueKey, isLanguage, parseIssueKey } from '@/modules/issues';
import { getPreview } from '@/modules/ingest/server';
import { listIssues } from '@/modules/issues/server';
import { requireAdminPage } from '../../../../_lib/guard';
import { ADMIN_STRINGS } from '../../../../_lib/strings';
import { BackToList, FocusOnAnswer } from '../../../_components/form-bits';
import { listAddress } from '../../../_lib/list-address';
import { PreviewRow } from './_components/preview-row';
import { UploadForm } from './upload-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: ADMIN_STRINGS.articles.title };

type Props = {
  params: Promise<{ key: string; lang: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** SCR-08 — upload the Word file of one Language variant; SCR-09 — its preview, once this session holds one. */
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
    const notice = (await searchParams).notice;
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-4">
        <BackToList href={back} />
        <h1 className="text-2xl font-bold">{ADMIN_STRINGS.articles.preview.heading(row.label, lang)}</h1>
        <PreviewBody preview={preview} issueKey={row.key} lang={lang} notice={typeof notice === 'string' ? notice : undefined} />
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

const NOTICES = ['blocked', 'stale', 'failed'] as const;

/** SCR-09 below the h1: notices, summary, the actions, one PreviewRow per article, what a replace removes. */
function PreviewBody({
  preview,
  issueKey,
  lang,
  notice,
}: {
  preview: PreviewView;
  issueKey: string;
  lang: 'uk' | 'ru';
  notice: string | undefined;
}) {
  const P = ADMIN_STRINGS.articles.preview;
  const base = `/admin/issues/${issueKey}/${lang}/articles`;
  const live = preview.articles.filter((a) => !a.excluded);
  const untagged = live.filter((a) => a.problems.includes('no_tag')).length;
  const excluded = preview.articles.length - live.length;
  const replace = preview.replaces !== null;
  const shown = NOTICES.find((n) => n === notice);
  const named = (problem: 'no_tag' | 'seo_title' | 'seo_description') =>
    live.filter((a) => a.problems.includes(problem));
  const articleLink = (ref: string, text: string) => (
    <Link href={`${base}/${ref}`} className="underline underline-offset-4">
      {text}
    </Link>
  );

  return (
    <>
      {shown && (
        <FocusOnAnswer answer={{ kind: shown }}>
          {shown === 'blocked' && (
            <Alert variant="destructive">
              <p className="font-medium">{P.blocked.title}</p>
              {named('no_tag').length > 0 && (
                <>
                  <p>{P.blocked.noTag}</p>
                  <ul className="list-disc pl-5">
                    {named('no_tag').map((a) => (
                      <li key={a.ref}>{articleLink(a.ref, a.title)}</li>
                    ))}
                  </ul>
                </>
              )}
              {(named('seo_title').length > 0 || named('seo_description').length > 0) && (
                <>
                  <p>{P.blocked.seo}</p>
                  <ul className="list-disc pl-5">
                    {named('seo_title').map((a) => (
                      <li key={`${a.ref}-t`}>{articleLink(a.ref, P.blocked.seoTitleLink(a.title))}</li>
                    ))}
                    {named('seo_description').map((a) => (
                      <li key={`${a.ref}-d`}>{articleLink(a.ref, P.blocked.seoDescriptionLink(a.title))}</li>
                    ))}
                  </ul>
                </>
              )}
            </Alert>
          )}
          {shown === 'stale' && <Alert>{P.stale}</Alert>}
          {shown === 'failed' && <Alert variant="destructive">{P.failed}</Alert>}
        </FocusOnAnswer>
      )}
      {preview.replaces !== null && <Alert variant="destructive">{P.replaceAlert(preview.replaces)}</Alert>}
      <p className="text-sm text-muted-foreground">{P.summary(live.length, untagged, excluded)}</p>
      <div className="flex flex-wrap items-center gap-3">
        {live.length > 0 ? (
          <Button asChild>
            <Link href={`${base}/publish`}>{P.publish}</Link>
          </Button>
        ) : (
          <>
            <Button type="button" disabled>
              {P.publish}
            </Button>
            <p className="text-sm text-muted-foreground">{P.nothingToPublish}</p>
          </>
        )}
        <Button asChild variant="outline">
          <Link href={`${base}?new=1`}>{ADMIN_STRINGS.articles.newFile}</Link>
        </Button>
      </div>
      <ol className="flex flex-col gap-3">
        {preview.articles.map((article, i) => (
          <PreviewRow
            key={article.ref}
            row={article}
            number={i + 1}
            first={i === 0}
            variantId={preview.variantId}
            version={preview.version}
            issueKey={issueKey}
            lang={lang}
            replace={replace}
          />
        ))}
      </ol>
      {replace && preview.removed.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{P.willBeRemoved(preview.removed.length)}</h2>
          <ul className="list-disc pl-5 text-sm">
            {preview.removed.map((r) => (
              <li key={r.articleId}>{r.title}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
