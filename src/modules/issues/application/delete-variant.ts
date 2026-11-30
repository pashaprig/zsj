/**
 * Delete a Language variant while unpublished (sad.md flow 2, AC-09, AC-10): the store locks the Issue and
 * the variant rows, applies the delete rule and commits; the Cover files go after the commit.
 */
import type { CoverStore, DeleteConfirmed, IssueLog, IssueStore } from './admin-ports';

export type DeleteVariantDeps = { store: IssueStore; coverStore: CoverStore; log?: IssueLog };

/**
 * `confirmed` is what the Admin saw on the delete page; when it no longer holds (another tab deleted or added a
 * variant meanwhile) the store refuses with ConflictError issue_changed and nothing is deleted.
 */
export async function deleteVariant(
  deps: DeleteVariantDeps,
  variantId: string,
  confirmed?: DeleteConfirmed,
): Promise<{ issueDeleted: boolean }> {
  const { issueDeleted } = await deps.store.deleteVariant(variantId, confirmed);
  try {
    await deps.coverStore.removeVariant(variantId);
  } catch (err) {
    // The row is gone; its orphaned files are removed by the startup sweep (ADR-0002).
    deps.log?.event('issues.cover.remove.failed', { error: err instanceof Error ? err.name : 'unknown' });
  }
  return { issueDeleted };
}
