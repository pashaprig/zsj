'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { CorrectResult, PreviewArticleView } from '@/modules/ingest/server';
import { AdminForm } from '../../../../../_components/admin-form';
import { SESSION_ENDED } from '../../../../../_lib/session-ended';
import { ADMIN_STRINGS } from '../../../../../_lib/strings';
import { correctPreview } from '../actions';
import { TagInput } from './tag-input';

const S = ADMIN_STRINGS.articles.article;
const P = ADMIN_STRINGS.articles.preview;

const SEO_TITLE_MAX = 70;
const SEO_DESCRIPTION_MAX = 160;

function SubmitButton({ label, variant = 'outline' }: { label: string; variant?: 'default' | 'outline' | 'ghost' }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size="sm" disabled={pending}>
      {pending ? S.saving : label}
    </Button>
  );
}

function Saved({ result }: { result: CorrectResult | undefined }) {
  return result?.ok ? (
    <p role="status" className="text-sm text-muted-foreground">
      {S.saved}
    </p>
  ) : null;
}

/** The search-engine fields the last answer flagged. */
const flaggedSeo = (result: CorrectResult | undefined, ref: string) => {
  const flagged = new Set<'seo_title' | 'seo_description'>();
  if (result && !result.ok && result.code === 'validation_error')
    for (const error of result.errors) if (error.ref === ref && error.field !== 'tags') flagged.add(error.field);
  return flagged;
};

function Counter({ length, max, flagged }: { length: number; max: number; flagged: boolean }) {
  const bad = flagged || length < 1 || length > max;
  return <span className={bad ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>{`${length}/${max}`}</span>;
}

type SeoProps = { article: PreviewArticleView; result: CorrectResult | undefined };

/** The two search-engine fields with live counters; the server's verdict shows until the Admin edits the field. */
function SeoFields({ article, result }: SeoProps) {
  const from = `${article.seoTitle}\u0000${article.seoDescription}`;
  const [fields, setFields] = useState({
    from,
    seen: result,
    title: article.seoTitle,
    description: article.seoDescription,
    touched: '',
  });
  // The page hands over other values after a save elsewhere (a changed match): follow them; a new answer
  // flags its fields again.
  if (fields.from !== from)
    setFields({ from, seen: result, title: article.seoTitle, description: article.seoDescription, touched: '' });
  else if (fields.seen !== result) setFields({ ...fields, seen: result, touched: '' });

  const flagged = flaggedSeo(result, article.ref);
  const titleFlag = flagged.has('seo_title') && !fields.touched.includes('t');
  const descriptionFlag = flagged.has('seo_description') && !fields.touched.includes('d');

  return (
    <>
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="seo-title">{S.seoTitle}</Label>
          <Counter length={fields.title.length} max={SEO_TITLE_MAX} flagged={titleFlag} />
        </div>
        <Input
          id="seo-title"
          name="seoTitle"
          value={fields.title}
          aria-invalid={titleFlag || undefined}
          onChange={(event) => setFields((was) => ({ ...was, title: event.target.value, touched: was.touched + 't' }))}
        />
        {titleFlag && <p className="text-sm text-destructive">{S.titleRule}</p>}
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="seo-description">{S.seoDescription}</Label>
          <Counter length={fields.description.length} max={SEO_DESCRIPTION_MAX} flagged={descriptionFlag} />
        </div>
        <Textarea
          id="seo-description"
          name="seoDescription"
          rows={4}
          value={fields.description}
          aria-invalid={descriptionFlag || undefined}
          onChange={(event) =>
            setFields((was) => ({ ...was, description: event.target.value, touched: was.touched + 'd' }))
          }
        />
        {descriptionFlag && <p className="text-sm text-destructive">{S.descriptionRule}</p>}
      </div>
    </>
  );
}

type Props = {
  article: PreviewArticleView;
  /** Each article's number in the preview, by ref — what «зіставлено зі статтею N» names. */
  numbers: Record<string, number>;
};

/** The blocks of SCR-10: each its own form posting `correctPreview` with the page's version and one correction. */
export function ArticleEditor({ article, numbers }: Props) {
  const router = useRouter();
  const { ref, version } = article;
  const base = `/admin/issues/${article.issue.key}/${article.language}/articles`;
  const formKey = `${base}/${ref}`;

  async function action(previous: CorrectResult | undefined, formData: FormData) {
    const result = await correctPreview(previous, formData);
    // A correction is saved at once — also when a search-engine field was refused; the page shows the new version.
    if (result !== SESSION_ENDED && (result.ok || (result.code === 'validation_error' && result.version !== null)))
      router.refresh();
    return result;
  }

  const hidden = (op: string) => (
    <>
      <input type="hidden" name="variantId" value={article.variantId} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="issueKey" value={article.issue.key} />
      <input type="hidden" name="lang" value={article.language} />
      <input type="hidden" name="op" value={op} />
      <input type="hidden" name="ref" value={ref} />
    </>
  );

  const lastSplit = article.body.length - 2; // the domain refuses a split at the last block
  const holder = (result: CorrectResult | undefined) =>
    result && !result.ok && result.code === 'conflict' && result.reason === 'match_taken' ? result.heldBy : null;

  return (
    <div className="flex flex-col gap-6">
      {article.excluded && (
        <Alert className="flex flex-col gap-2">
          <p>{S.excludedAlert}</p>
          <AdminForm action={action} formKey={formKey}>
            {() => (
              <>
                {hidden('exclude')}
                <input type="hidden" name="excluded" value="0" />
                <SubmitButton label={S.restore} />
              </>
            )}
          </AdminForm>
        </Alert>
      )}

      <AdminForm action={action} formKey={formKey} className="flex flex-col gap-2">
        {(result) => (
          <>
            {hidden('edit_title')}
            <Label htmlFor="title">{S.title}</Label>
            <Input id="title" name="title" defaultValue={article.title} />
            <div className="flex items-center gap-3">
              <SubmitButton label={S.saveTitle} />
              <Saved result={result} />
            </div>
          </>
        )}
      </AdminForm>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{S.text}</h2>
        {article.body.map((block, i) => (
          <div key={`${version}:${i}`} className="flex flex-col gap-1">
            {i >= 1 && i <= lastSplit && (
              <AdminForm action={action} formKey={formKey}>
                {() => (
                  <>
                    {hidden('split')}
                    <input type="hidden" name="atBlock" value={i} />
                    <SubmitButton label={S.split} variant="ghost" />
                  </>
                )}
              </AdminForm>
            )}
            <Label htmlFor={`block-${i}`} className={block.kind === 'subheading' ? undefined : 'sr-only'}>
              {block.kind === 'subheading' ? S.subheading : S.paragraph(i + 1)}
            </Label>
            <Textarea
              id={`block-${i}`}
              name="blockText"
              form="edit-text"
              rows={Math.min(12, Math.max(block.kind === 'subheading' ? 1 : 3, Math.ceil(block.text.length / 40)))}
              defaultValue={block.text}
            />
          </div>
        ))}
        <AdminForm id="edit-text" action={action} formKey={formKey} className="flex items-center gap-3">
          {(result) => (
            <>
              {hidden('edit_text')}
              {article.body.map((block, i) => (
                <input key={`${version}:${i}`} type="hidden" name="blockKind" value={block.kind} />
              ))}
              <SubmitButton label={S.saveText} />
              <Saved result={result} />
            </>
          )}
        </AdminForm>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{S.tags}</h2>
        <TagInput
          variantId={article.variantId}
          version={version}
          issueKey={article.issue.key}
          lang={article.language}
          articleRef={ref}
          tags={article.tags}
        />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{S.seo}</h2>
        <AdminForm action={action} formKey={formKey} className="flex flex-col gap-3">
          {(result) => (
            <>
              {hidden('set_seo')}
              <SeoFields article={article} result={result} />
              <div className="flex items-center gap-3">
                <SubmitButton label={S.seoSave} />
                <Saved result={result} />
              </div>
            </>
          )}
        </AdminForm>
      </section>

      {article.matchOptions && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{S.match}</h2>
          {article.match && (article.match.textChanged || article.match.addressChanged) && (
            <div className="flex flex-wrap gap-1">
              {article.match.textChanged && <Badge variant="destructive">{P.textChanged}</Badge>}
              {article.match.addressChanged && <Badge variant="destructive">{P.addressChanged}</Badge>}
            </div>
          )}
          {article.match && <p className="text-sm text-muted-foreground">{S.matchNote}</p>}
          <AdminForm action={action} formKey={formKey} className="flex flex-col gap-2">
            {(result) => {
              const taken = holder(result);
              return (
                <>
                  {hidden('set_match')}
                  {taken && (
                    <Alert variant="destructive">
                      <p>{S.matchTaken(taken.title)}</p>
                      <Link href={`${base}/${taken.ref}`} className="underline underline-offset-4">
                        {S.openHolder}
                      </Link>
                    </Alert>
                  )}
                  <Label htmlFor="match" className="sr-only">
                    {S.match}
                  </Label>
                  <select
                    id="match"
                    name="articleId"
                    defaultValue={article.match?.articleId ?? ''}
                    className="h-9 w-full rounded-md border border-border bg-background px-3 text-base md:text-sm"
                    onChange={(event) => event.currentTarget.form?.requestSubmit()}
                  >
                    <option value="">{S.noMatch}</option>
                    {article.matchOptions!.map((option) => (
                      <option key={option.articleId} value={option.articleId}>
                        {`${option.position}. ${option.title}${
                          option.heldByRef && option.heldByRef !== ref && numbers[option.heldByRef]
                            ? S.heldBy(numbers[option.heldByRef]!)
                            : ''
                        }`}
                      </option>
                    ))}
                  </select>
                  <Saved result={result} />
                </>
              );
            }}
          </AdminForm>
        </section>
      )}

      {!article.excluded && (
        <AdminForm action={action} formKey={formKey}>
          {() => (
            <>
              {hidden('exclude')}
              <input type="hidden" name="excluded" value="1" />
              <input type="hidden" name="returnTo" value="list" />
              <SubmitButton label={S.exclude} />
            </>
          )}
        </AdminForm>
      )}
    </div>
  );
}
