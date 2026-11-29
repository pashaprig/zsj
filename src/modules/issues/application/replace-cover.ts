/**
 * Replace a variant's Cover (sad.md flow 3, AC-03, AC-08): files first under a new version, then the version
 * committed under the row lock, then the old copies removed. Any refusal keeps the current Cover.
 */
import { NotFoundError, ValidationError } from '@/shared/errors';
import { newId } from '@/shared/ids';
import type { CoverProcessor, CoverStore, IssueListReader, IssueStore, StoredVariant } from './admin-ports';
import { discard, judgeCover, storeCover } from './cover-steps';

export type ReplaceCoverDeps = {
  store: IssueStore;
  reader: IssueListReader;
  processor: CoverProcessor;
  coverStore: CoverStore;
};
export type ReplaceCoverInput = { variantId: string; cover: Uint8Array | undefined };

export async function replaceCover(deps: ReplaceCoverDeps, input: ReplaceCoverInput): Promise<StoredVariant> {
  const reason = await judgeCover(deps.processor, input.cover);
  if (reason) throw new ValidationError('Invalid input', { covers: [{ reason }] });

  const current = await deps.reader.variantById(input.variantId);
  if (!current) throw new NotFoundError('The variant no longer exists');

  const version = newId();
  let oldVersion: string;
  try {
    await storeCover(deps, current.id, version, input.cover!);
    oldVersion = await deps.store.replaceCoverVersion(current.id, version);
  } catch (err) {
    await discard(() => deps.coverStore.removeVersion(current.id, version));
    throw err;
  }
  await discard(() => deps.coverStore.removeVersion(current.id, oldVersion));

  return {
    id: current.id,
    issueId: current.issueId,
    language: current.language,
    coverVersion: version,
    publishedAt: current.publishedAt,
  };
}
