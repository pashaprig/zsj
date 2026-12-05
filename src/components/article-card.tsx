import { Link } from '@/i18n/navigation';

/** Intrinsic size of a Cover thumbnail, as in IssueTile, so the box is reserved before the picture loads. */
const THUMB_WIDTH = 283;
const THUMB_HEIGHT = 400;

type Props = {
  title: string;
  /** Plain text — never HTML (spec §6.1). */
  excerpt: string;
  /** «№11, 2026» — from the shared domain formatter. */
  label: string;
  /** Locale-less article address, e.g. `/archive/2026-11/<slug>`. */
  href: string;
  /** Language variant of the article: the card opens its one address on that version of the site. */
  language: 'uk' | 'ru';
  thumbUrl: string;
  /** First cards load eagerly, the rest lazily. */
  eager: boolean;
};

/** One search result: the title is a link stretched over the whole card. Tags are never shown (AC-13b). */
export function ArticleCard({ title, excerpt, label, href, language, thumbUrl, eager }: Props) {
  return (
    <article lang={language === 'ru' ? 'ru' : undefined} className="relative flex gap-3 rounded-md border border-border p-3 focus-within:ring-2 focus-within:ring-ring">
      {/* Plain <img>: Covers are already sized copies, no Next.js image optimizer (sad.md §8 Images). */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={thumbUrl}
        alt=""
        width={THUMB_WIDTH}
        height={THUMB_HEIGHT}
        loading={eager ? 'eager' : 'lazy'}
        className="h-auto w-20 shrink-0 self-start rounded-md border border-border bg-muted"
      />
      <div className="min-w-0 space-y-1">
        <h2 className="text-base font-semibold">
          <Link href={href} locale={language === 'ru' ? 'ru' : undefined} className="hover:underline focus-visible:outline-none after:absolute after:inset-0">
            {title}
          </Link>
        </h2>
        <p className="text-sm text-muted-foreground">«{excerpt}»</p>
        <p className="text-sm font-medium">{label}</p>
      </div>
    </article>
  );
}
