/**
 * Create an Issue with one or both Language variants, each with its Cover (sad.md flow 1, AC-01–AC-04).
 * Order: every field and picture error collected → held-number pre-check → Covers processed one at a time
 * and written → one insert transaction. A lost race removes the copies just written.
 */
import { ConflictError, ValidationError } from '@/shared/errors';
import { newId } from '@/shared/ids';
import type { CoverReason } from '../domain/cover-rules';
import { heldNumbers, parseIssueDraft, type FieldError } from '../domain/issue-draft';
import { formatIssueKey } from '../domain/issue-key';
import { LANGUAGES, type Language } from '../domain/language';
import type { Clock, CoverProcessor, CoverStore, IssueStore, NewVariantRow, StoredIssue } from './admin-ports';
import { discard, judgeCover, storeCover } from './cover-steps';

export type CreateIssueDeps = {
  store: IssueStore;
  processor: CoverProcessor;
  coverStore: CoverStore;
  clock: Clock;
};

export type CreateIssueInput = {
  year: string;
  number: string;
  languages: readonly string[];
  covers: Partial<Record<Language, Uint8Array>>;
};

export type CoverError = { language: Language; reason: CoverReason };

export async function createIssue(deps: CreateIssueDeps, input: CreateIssueInput): Promise<StoredIssue> {
  const parsed = parseIssueDraft(input, deps.clock.now());
  const chosen = LANGUAGES.filter((l) => input.languages.includes(l));

  const covers: CoverError[] = [];
  for (const language of chosen) {
    const reason = await judgeCover(deps.processor, input.covers[language]);
    if (reason) covers.push({ language, reason });
  }
  if (!parsed.ok || covers.length > 0) {
    const fields: FieldError[] = parsed.ok ? [] : parsed.fields;
    throw new ValidationError('Invalid input', { fields, covers });
  }
  const { draft } = parsed;
  const numbers = heldNumbers(draft);

  const holder = await deps.store.findHolder(draft.year, numbers);
  if (holder) {
    throw new ConflictError('This Issue already exists', {
      reason: 'issue_exists',
      holder_key: formatIssueKey(holder),
    });
  }

  const issue = { id: newId(), year: draft.year, numberLow: draft.numberLow, numberHigh: draft.numberHigh };
  const variants: NewVariantRow[] = [];
  try {
    for (const language of draft.languages) {
      const row = { id: newId(), language, coverVersion: newId() };
      variants.push(row);
      await storeCover(deps, row.id, row.coverVersion, input.covers[language]!);
    }
    await deps.store.createIssue({ issue, numbers, variants });
  } catch (err) {
    for (const v of variants) await discard(() => deps.coverStore.removeVariant(v.id));
    throw err;
  }

  return { ...issue, variants: variants.map((v) => ({ ...v, issueId: issue.id, publishedAt: null })) };
}
