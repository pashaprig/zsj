import { parseArchiveSegment } from '@/modules/issues';

export type SwitchTarget = string | { pathname: '/archive'; query: { year: string } };

/**
 * Where the language switch leads from `pathname` (locale-less), ADR-0003.
 * Issue, article and archive year pages → the other language's archive with a year hint,
 * never the same Issue's other variant; a malformed archive address → the archive root;
 * any other page keeps its path. Built from the address only — no knowledge of the other
 * language's data.
 */
export function switchTarget(pathname: string, now: Date): SwitchTarget {
  if (pathname !== '/archive' && !pathname.startsWith('/archive/')) return pathname;
  const [segment = '', ...rest] = pathname.slice('/archive/'.length).split('/');
  const parsed = parseArchiveSegment(segment, now);
  const year =
    parsed?.kind === 'year' && rest.length === 0
      ? parsed.year
      : parsed?.kind === 'issue' && rest.length <= 1
        ? parsed.key.year
        : null;
  return year === null ? '/archive' : { pathname: '/archive', query: { year: String(year) } };
}
