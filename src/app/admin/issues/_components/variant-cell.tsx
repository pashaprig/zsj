import Link from 'next/link';
import { Button } from '@/components/ui/button';
import type { Language, VariantState } from '@/modules/issues';
import { ADMIN_STRINGS } from '../../_lib/strings';

const S = ADMIN_STRINGS.issues;

/**
 * VariantCell (screens.md SCR-01): one language of an Issue in one of three states — no variant (neutral),
 * no articles yet, published (never a delete action, AC-10). The thumbnail sits in a fixed box and comes
 * through the guarded Admin Cover route, so an unpublished Cover never leaves the Admin area (AC-11).
 * The article upload link leads to SCR-08 (or SCR-09 when this session holds a preview).
 */
export function VariantCell({
  issueKey,
  language,
  variant,
  eager,
}: {
  issueKey: string;
  language: Language;
  variant: VariantState;
  eager?: boolean;
}) {
  const base = `/admin/issues/${issueKey}/${language}`;
  const name = (
    <span className="w-10 shrink-0 text-sm font-medium text-muted-foreground">
      {S.languageShort[language]}
    </span>
  );

  if (variant.state === 'none') {
    return (
      <div className="flex items-center gap-3">
        {name}
        <span className="text-sm text-muted-foreground">{S.noVariant}</span>
        <Button asChild variant="outline" size="sm" className="ml-auto">
          <Link href={`${base}/add`}>{S.add}</Link>
        </Button>
      </div>
    );
  }

  const published = variant.state === 'published';
  return (
    <div className="flex items-start gap-3">
      {name}
      {/* eslint-disable-next-line @next/next/no-img-element -- a guarded, never-cached Admin route, not an optimizable asset */}
      <img
        src={`/admin/covers/${variant.variantId}/thumb?v=${variant.coverVersion}`}
        alt={S.coverMissing}
        width={80}
        height={112}
        loading={eager ? 'eager' : 'lazy'}
        className="h-28 w-20 shrink-0 rounded border bg-muted object-cover text-xs"
      />
      <div className="flex min-w-0 flex-col gap-2">
        <span className="text-sm">{published ? S.published(variant.articleCount) : S.noArticles}</span>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`${base}/articles`}>{published ? S.replaceArticles : S.uploadArticles}</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`${base}/cover`}>{S.replaceCover}</Link>
          </Button>
          {!published && (
            <Button asChild variant="ghost" size="sm">
              <Link href={`${base}/delete`}>{S.delete}</Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
