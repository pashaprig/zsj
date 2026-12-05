'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormStatus } from 'react-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Language } from '@/modules/issues';
import type { PreviewView } from '@/modules/ingest/server';
import { AdminForm } from '../../../../../_components/admin-form';
import { SESSION_ENDED, type SessionEnded } from '../../../../../_lib/session-ended';
import { ADMIN_STRINGS } from '../../../../../_lib/strings';
import { correctPreview } from '../actions';

const S = ADMIN_STRINGS.articles.preview;

type Row = PreviewView['articles'][number];

/** 4120 -> «4 120» with a no-break space. */
const grouped = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" size="sm" disabled={pending}>
      {pending ? S.pending : label}
    </Button>
  );
}

type Props = {
  row: Row;
  number: number;
  first: boolean;
  variantId: string;
  version: string;
  issueKey: string;
  lang: Language;
  /** The variant already has published articles: rows show what they replace. */
  replace: boolean;
};

/** One article of the preview (SCR-09): its facts and the plain forms «join» and «exclude» — each carries the page's version. */
export function PreviewRow({ row, number, first, variantId, version, issueKey, lang, replace }: Props) {
  const router = useRouter();
  const formKey = `/admin/issues/${issueKey}/${lang}/articles`;

  async function action(previous: unknown, formData: FormData): Promise<Awaited<ReturnType<typeof correctPreview>>> {
    const result = await correctPreview(previous as never, formData);
    // The correction is saved at once; the page shows the new version.
    if (result !== SESSION_ENDED) router.refresh();
    return result as Exclude<typeof result, SessionEnded> | SessionEnded;
  }

  const hidden = (op: string, excluded?: '0' | '1') => (
    <>
      <input type="hidden" name="variantId" value={variantId} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="issueKey" value={issueKey} />
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="op" value={op} />
      <input type="hidden" name="ref" value={row.ref} />
      {excluded !== undefined && <input type="hidden" name="excluded" value={excluded} />}
    </>
  );

  const problems = new Set(row.problems);
  const offeredAsNew = replace && !row.excluded && !row.match;

  return (
    <li id={row.ref} className={`flex flex-col gap-2 rounded-lg border p-3 ${row.excluded ? 'bg-muted text-muted-foreground' : ''}`}>
      <div className="flex gap-2">
        <span className="font-medium">{number}.</span>
        <Link
          href={`/admin/issues/${issueKey}/${lang}/articles/${row.ref}`}
          className="font-medium underline-offset-4 hover:underline"
        >
          {row.title}
        </Link>
      </div>
      <p className="line-clamp-2 text-sm">{row.beginning}</p>
      <p className="text-sm text-muted-foreground">
        {S.length(grouped(row.length))}
        {row.tags.length > 0 && ` · ${S.tags(row.tags.join(', '))}`}
      </p>
      <div className="flex flex-wrap gap-1">
        {row.fragment && <Badge variant="secondary">{S.fragment}</Badge>}
        {row.excluded && <Badge variant="outline">{S.excluded}</Badge>}
        {problems.has('no_tag') && <Badge variant="destructive">{S.noTag}</Badge>}
        {problems.has('seo_title') && <Badge variant="destructive">{S.seoTitle}</Badge>}
        {problems.has('seo_description') && <Badge variant="destructive">{S.seoDescription}</Badge>}
        {offeredAsNew && <Badge variant="secondary">{S.newArticle}</Badge>}
        {replace && !row.excluded && row.match?.textChanged && <Badge variant="destructive">{S.textChanged}</Badge>}
        {replace && !row.excluded && row.match?.addressChanged && <Badge variant="destructive">{S.addressChanged}</Badge>}
      </div>
      {replace && !row.excluded && row.match && <p className="text-sm">{S.replaces(row.match.title)}</p>}
      <div className="flex flex-wrap gap-2">
        {!first && (
          <AdminForm action={action} formKey={formKey}>
            {() => (
              <>
                {hidden('join_previous')}
                <SubmitButton label={S.join} />
              </>
            )}
          </AdminForm>
        )}
        <AdminForm action={action} formKey={formKey}>
          {() => (
            <>
              {hidden('exclude', row.excluded ? '0' : '1')}
              <SubmitButton label={row.excluded ? S.restore : S.exclude} />
            </>
          )}
        </AdminForm>
      </div>
    </li>
  );
}
