/**
 * Issue key and archive year — the one strict parser for the archive address segment
 * (sad.md §4, strategic choice 4) and the one formatter for «№7–8, 2026».
 * Pure: no I/O, the clock is passed in.
 */

/** An Issue's identity: year + number(s). A single issue has `low === high`; a double one `high === low + 1`. */
export type IssueKey = { year: number; low: number; high: number };

export type ArchiveSegment = { kind: 'year'; year: number } | { kind: 'issue'; key: IssueKey };

/** First year of the paper (issue-create AC-02). */
export const FIRST_YEAR = 2002;
export const MIN_NUMBER = 1;
export const MAX_NUMBER = 24;

const ISSUE_KEY_RE = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/;
const YEAR_RE = /^\d{4}$/;

/** «2026-11» → (2026, 11, 11); «2026-07-08» → (2026, 7, 8); anything else → null. */
export function parseIssueKey(text: string): IssueKey | null {
  const m = ISSUE_KEY_RE.exec(text);
  if (!m) return null;
  const year = Number(m[1]);
  const low = Number(m[2]);
  const high = m[3] === undefined ? low : Number(m[3]);
  if (m[3] !== undefined && high !== low + 1) return null;
  if (low < MIN_NUMBER || high > MAX_NUMBER) return null;
  return { year, low, high };
}

/** «2026» → 2026 when it is a year of the paper (2002 … next calendar year of `now`), else null. */
export function parseYear(text: string, now: Date): number | null {
  if (!YEAR_RE.test(text)) return null;
  const year = Number(text);
  return year >= FIRST_YEAR && year <= now.getUTCFullYear() + 1 ? year : null;
}

/** Classifies the single dynamic archive segment: a year, an Issue key, or nothing (→ «page not found»). */
export function parseArchiveSegment(text: string, now: Date): ArchiveSegment | null {
  const year = parseYear(text, now);
  if (year !== null) return { kind: 'year', year };
  const key = parseIssueKey(text);
  return key ? { kind: 'issue', key } : null;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** The readable address segment: «2026-03» / «2026-07-08». */
export function formatIssueKey(key: IssueKey): string {
  const base = `${key.year}-${pad2(key.low)}`;
  return key.high === key.low ? base : `${base}-${pad2(key.high)}`;
}

/** The human label: «№3, 2026» / «№7–8, 2026» (en dash). */
export function formatIssueLabel(key: IssueKey): string {
  const numbers = key.high === key.low ? `${key.low}` : `${key.low}–${key.high}`;
  return `№${numbers}, ${key.year}`;
}

/** Newest first: by year, then by the higher number (a double issue sorts by its higher number). */
export function compareIssues(a: IssueKey, b: IssueKey): number {
  return b.year - a.year || b.high - a.high;
}
