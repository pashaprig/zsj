'use server';

import { deleteVariant } from '@/modules/issues/server';
import { ConflictError, NotFoundError } from '@/shared/errors';
import { adminAction, type SessionEnded } from '../../../../_lib/guard';

/** api-sync-report §C DeleteVariantResult (SessionEnded is the guard's answer). */
export type DeleteVariantResult =
  | { ok: true; issueDeleted: boolean }
  | { ok: false; code: 'conflict'; reason: 'variant_published' | 'issue_changed' }
  | { ok: false; code: 'not_found' };

/**
 * Delete an unpublished variant (sad.md flow 2, AC-09, AC-10): the Admin session first (AC-12), then the
 * use case, which locks the Issue and the variant rows and refuses a published variant.
 */
export async function deleteVariantAction(
  _previous: DeleteVariantResult | undefined,
  formData: FormData,
): Promise<DeleteVariantResult | SessionEnded> {
  return adminAction(async (): Promise<DeleteVariantResult> => {
    const variantId = formData.get('variantId');
    if (typeof variantId !== 'string' || variantId === '') return { ok: false, code: 'not_found' };
    // What the page asked: «delete the whole Issue» (1) or «delete this variant only» (0).
    const last = formData.get('lastVariant');
    const confirmed = last === '1' || last === '0' ? { issueDeleted: last === '1' } : undefined;
    try {
      const { issueDeleted } = await deleteVariant(variantId, confirmed);
      return { ok: true, issueDeleted };
    } catch (err) {
      if (err instanceof ConflictError) {
        const changed = (err.details as { reason?: unknown } | undefined)?.reason === 'issue_changed';
        return { ok: false, code: 'conflict', reason: changed ? 'issue_changed' : 'variant_published' };
      }
      if (err instanceof NotFoundError) return { ok: false, code: 'not_found' };
      throw err;
    }
  });
}
