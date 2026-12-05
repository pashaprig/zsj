import { formatIssueLabel, isLanguage, parseIssueKey, type Language } from '@/modules/issues';
import { ADMIN_STRINGS } from '../../_lib/strings';

/**
 * The list of Issues' address and its one-time notice after an action (screens.md SCR-01 «success» /
 * «error — refused or gone»): `/admin/issues?year=2026&done=created&at=2026-11#2026-11`.
 */

export const DONE = ['created', 'added', 'replaced', 'deleted_issue', 'deleted_variant', 'published'] as const;
export const ERRORS = ['variant_published', 'variant_gone', 'issue_gone', 'publish_gone'] as const;
export type Done = (typeof DONE)[number];
export type ListError = (typeof ERRORS)[number];

export type ListNotice = { done?: Done; at?: string; lang?: Language; error?: ListError; count?: number };

export const LIST_PATH = '/admin/issues';

/** The list address, opened at the Issue's year and anchored at its row. */
export function listAddress(notice: ListNotice & { year?: number } = {}): string {
  const key = notice.at ? parseIssueKey(notice.at) : null;
  const q = new URLSearchParams();
  const year = notice.year ?? key?.year;
  if (year !== undefined) q.set('year', String(year));
  if (notice.done) q.set('done', notice.done);
  if (key && notice.at && notice.done) q.set('at', notice.at);
  if (notice.lang) q.set('lang', notice.lang);
  if (notice.count !== undefined) q.set('count', String(notice.count));
  if (notice.error) q.set('error', notice.error);
  const query = q.toString();
  return `${LIST_PATH}${query ? `?${query}` : ''}${key && notice.at ? `#${notice.at}` : ''}`;
}

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The year asked for in the address, if it is a plain year. */
export function requestedYear(params: Params): number | undefined {
  const y = one(params.year);
  return y && /^\d{4}$/.test(y) ? Number(y) : undefined;
}

/** The address of this list page as the guard's return target. */
export function pathOf(params: Params): string {
  const year = requestedYear(params);
  return year === undefined ? LIST_PATH : `${LIST_PATH}?year=${year}`;
}

/** The notice to show, or null; anything unknown is ignored. */
export function noticeOf(params: Params): { kind: 'status' | 'alert'; text: string } | null {
  const S = ADMIN_STRINGS.issues;
  const error = one(params.error);
  if (error && (ERRORS as readonly string[]).includes(error)) {
    return { kind: 'alert', text: S.error[error as ListError] };
  }
  const done = one(params.done);
  if (done === 'replaced') return { kind: 'status', text: S.done.replaced };
  const at = one(params.at);
  const key = at ? parseIssueKey(at) : null;
  if (!key) return null;
  const label = formatIssueLabel(key);
  const lang = one(params.lang);
  const variant = lang && isLanguage(lang) ? S.languageVariant[lang] : null;
  if (done === 'created') return { kind: 'status', text: S.done.created(label) };
  if (done === 'deleted_issue') return { kind: 'status', text: S.done.deletedIssue(label) };
  if (done === 'added' && variant) return { kind: 'status', text: S.done.added(variant, label) };
  const count = one(params.count);
  if (done === 'published' && lang && isLanguage(lang) && count && /^\d+$/.test(count))
    return { kind: 'status', text: S.done.published(Number(count), label, lang) };
  if (done === 'deleted_variant' && variant)
    return { kind: 'status', text: S.done.deletedVariant(variant, label) };
  return null;
}
