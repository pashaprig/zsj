import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { getPreview, getPreviewArticle } from '@/modules/ingest/server';
import { formatIssueKey, isLanguage, parseIssueKey } from '@/modules/issues';
import { listIssues } from '@/modules/issues/server';
import { requireAdminPage } from '../../../../../_lib/guard';
import { ADMIN_STRINGS } from '../../../../../_lib/strings';
import { listAddress } from '../../../../_lib/list-address';
import { ArticleEditor } from '../_components/article-editor';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: ADMIN_STRINGS.articles.title };

type Props = { params: Promise<{ key: string; lang: string; ref: string }> };

/** SCR-10 — one article of this session's preview: title, text, tags, search-engine fields, replaced article, exclusion. */
export default async function PreviewArticlePage({ params }: Props) {
  await requireAdminPage(`/admin/issues/${(await params).key}/${(await params).lang}/articles/${(await params).ref}`);
  const { key: keyText, lang, ref } = await params;
  // The guard statement above must stay the first one (tests/admin-guard.test.ts); this second, cookie-only
  // check hands over the session whose id keys the preview.
  const session = await requireAdminPage(`/admin/issues/${keyText}/${lang}/articles/${ref}`);
  const parsed = parseIssueKey(keyText);
  if (!parsed || !isLanguage(lang)) notFound();

  const issueKey = formatIssueKey(parsed);
  const base = `/admin/issues/${issueKey}/${lang}/articles`;
  const list = await listIssues(parsed.year);
  const variant = list.openYear === parsed.year ? list.issues.find((i) => i.key === issueKey)?.variants[lang] : undefined;
  if (!variant || variant.state === 'none') redirect(listAddress({ at: issueKey, error: 'variant_gone' }));

  const [article, preview] = await Promise.all([
    getPreviewArticle(variant.variantId, session.id, ref),
    getPreview(variant.variantId, session.id),
  ]);
  if (!article || !preview) redirect(base);

  const S = ADMIN_STRINGS.articles.article;
  const numbers = Object.fromEntries(preview.articles.map((a, i) => [a.ref, i + 1]));

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <Button asChild variant="link" className="self-start px-0">
        <Link href={`${base}#${article.ref}`}>{S.back}</Link>
      </Button>
      <p className="text-sm text-muted-foreground">{S.place(numbers[article.ref] ?? 1, preview.articles.length)}</p>
      <h1 className="text-2xl font-bold">{article.title}</h1>
      <ArticleEditor article={article} numbers={numbers} />
    </div>
  );
}
