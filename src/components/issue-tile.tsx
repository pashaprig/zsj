import { Link } from '@/i18n/navigation';

/**
 * Intrinsic size of a Cover thumbnail (≤ 400 px on the longer side, issue-create §8 default),
 * set on the <img> so the grid reserves the box before the picture loads.
 */
const THUMB_WIDTH = 283;
const THUMB_HEIGHT = 400;

type Props = {
  /** Locale-less Issue page address, e.g. `/archive/2026-07-08`. */
  href: string;
  /** «№7–8, 2026» — from the shared domain formatter. */
  label: string;
  thumbUrl: string;
  /** First row loads eagerly, the rest lazily. */
  eager: boolean;
};

/** One Issue in a grid: the whole tile is one link to its Issue page. Reused by search and the home page. */
export function IssueTile({ href, label, thumbUrl, eager }: Props) {
  return (
    <Link href={href} className="group block space-y-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {/* Plain <img>: Covers are already sized copies, no Next.js image optimizer (sad.md §8 Images). */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={thumbUrl}
        alt={label}
        width={THUMB_WIDTH}
        height={THUMB_HEIGHT}
        loading={eager ? 'eager' : 'lazy'}
        className="h-auto w-full rounded-md border border-border bg-muted"
      />
      <span className="block text-sm font-medium group-hover:underline">{label}</span>
    </Link>
  );
}
