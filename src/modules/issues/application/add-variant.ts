/**
 * Add the other Language variant of an Issue with its Cover (sad.md flow 4, AC-03, AC-05, AC-06).
 * A taken language is refused before processing; a lost race removes the copies just written.
 */
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';
import { newId } from '@/shared/ids';
import { parseIssueKey, type IssueKey } from '../domain/issue-key';
import { isLanguage } from '../domain/language';
import type { CoverProcessor, CoverStore, IssueStore, StoredVariant } from './admin-ports';
import { discard, judgeCover, storeCover } from './cover-steps';

export type AddVariantDeps = { store: IssueStore; processor: CoverProcessor; coverStore: CoverStore };
export type AddVariantInput = { key: string; language: string; cover: Uint8Array | undefined };

export async function addVariant(
  deps: AddVariantDeps,
  input: AddVariantInput,
): Promise<{ key: IssueKey; variant: StoredVariant }> {
  const key = parseIssueKey(input.key);
  const language = input.language;
  if (!key || !isLanguage(language)) throw new NotFoundError('Issue not found');

  const reason = await judgeCover(deps.processor, input.cover);
  if (reason) throw new ValidationError('Invalid input', { covers: [{ reason }] });

  const issue = await deps.store.findIssue(key);
  if (!issue) throw new NotFoundError('The Issue no longer exists');
  const taken = issue.variants.find((v) => v.language === language);
  if (taken) {
    throw new ConflictError('This language already has a variant', {
      reason: 'language_taken',
      variant_id: taken.id,
    });
  }

  const row = { id: newId(), language, coverVersion: newId() };
  try {
    await storeCover(deps, row.id, row.coverVersion, input.cover!);
    await deps.store.addVariant(issue.id, row);
  } catch (err) {
    await discard(() => deps.coverStore.removeVariant(row.id));
    throw err;
  }
  return { key, variant: { ...row, issueId: issue.id, publishedAt: null } };
}
