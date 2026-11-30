/**
 * The Issue draft — the one judge of an Issue's identity fields on create (AC-02, openapi FieldError).
 * Pure: no I/O, the clock is passed in.
 */
import { FIRST_YEAR, MAX_NUMBER, MIN_NUMBER } from './issue-key';
import { LANGUAGES, type Language } from './language';

export type IssueDraftInput = { year: string; number: string; languages: readonly string[] };

export type IssueDraft = { year: number; numberLow: number; numberHigh: number; languages: Language[] };

export type DraftField = 'year' | 'number' | 'languages';
export type DraftRule = 'year_required' | 'year_range' | 'number_required' | 'number_format' | 'language_required';
export type FieldError = { field: DraftField; rule: DraftRule };

export type IssueDraftResult = { ok: true; draft: IssueDraft } | { ok: false; fields: FieldError[] };

const YEAR_RE = /^\d{4}$/;
/** «11», «7-8», «7–8» (en dash), spaces around the dash allowed. */
const NUMBER_RE = /^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?$/;

function parseYearField(text: string, today: Date): number | DraftRule {
  const value = text.trim();
  if (value === '') return 'year_required';
  if (!YEAR_RE.test(value)) return 'year_range';
  const year = Number(value);
  return year >= FIRST_YEAR && year <= today.getUTCFullYear() + 1 ? year : 'year_range';
}

function parseNumberField(text: string): { low: number; high: number } | DraftRule {
  const value = text.trim();
  if (value === '') return 'number_required';
  const m = NUMBER_RE.exec(value);
  if (!m) return 'number_format';
  const low = Number(m[1]);
  const high = m[2] === undefined ? low : Number(m[2]);
  if (low < MIN_NUMBER || high > MAX_NUMBER) return 'number_format';
  if (m[2] !== undefined && high !== low + 1) return 'number_format';
  return { low, high };
}

/** Parses the create form's identity fields, collecting every wrong field with its rule. */
export function parseIssueDraft(input: IssueDraftInput, today: Date): IssueDraftResult {
  const fields: FieldError[] = [];
  const year = parseYearField(input.year, today);
  if (typeof year === 'string') fields.push({ field: 'year', rule: year });
  const number = parseNumberField(input.number);
  if (typeof number === 'string') fields.push({ field: 'number', rule: number });
  const languages = LANGUAGES.filter((l) => input.languages.includes(l));
  if (languages.length === 0) fields.push({ field: 'languages', rule: 'language_required' });

  if (fields.length > 0 || typeof year === 'string' || typeof number === 'string') return { ok: false, fields };
  return { ok: true, draft: { year, numberLow: number.low, numberHigh: number.high, languages } };
}

/** The numbers an Issue holds: one for a single issue, two for a double one (AC-04). */
export function heldNumbers<T extends Pick<IssueDraft, 'numberLow' | 'numberHigh'>>(draft: T): number[] {
  return draft.numberLow === draft.numberHigh ? [draft.numberLow] : [draft.numberLow, draft.numberHigh];
}
