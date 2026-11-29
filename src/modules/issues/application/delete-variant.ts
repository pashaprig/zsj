/**
 * Delete a Language variant while unpublished (sad.md flow 2, AC-09, AC-10): the store locks the Issue and
 * the variant rows, applies the delete rule and commits; the Cover files go after the commit.
 */
import type { CoverStore, IssueLog, IssueStore } from './admin-ports';

export type DeleteVariantDeps = { store: IssueStore; coverStore: CoverStore; log?: IssueLog };

export async function deleteVariant(deps: DeleteVariantDeps, variantId: string): Promise<{ issueDeleted: boolean }> {
  const { issueDeleted } = await deps.store.deleteVariant(variantId);
  try {
    await deps.coverStore.removeVariant(variantId);
  } catch (err) {
    // The row is gone; its orphaned files are removed by the startup sweep (ADR-0002).
    deps.log?.event('issues.cover.remove.failed', { error: err instanceof Error ? err.name : 'unknown' });
  }
  return { issueDeleted };
}
