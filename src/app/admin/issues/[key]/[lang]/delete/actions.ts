'use server';

import { deleteVariant } from '@/modules/issues/server';
import { ConflictError, NotFoundError } from '@/shared/errors';
import { SESSION_ENDED, requireAdminAction, type SessionEnded } from '../../../../_lib/guard';

/** api-sync-report §C DeleteVariantResult (SessionEnded is the guard's answer). */
export type DeleteVariantResult =
  | { ok: true; issueDeleted: boolean }
  | { ok: false; code: 'conflict'; reason: 'variant_published' }
  | { ok: false; code: 'not_found' };

/**
 * Delete an unpublished variant (sad.md flow 2, AC-09, AC-10): the Admin session first (AC-12), then the
 * use case, which locks the Issue and the variant rows and refuses a published variant.
 */
export async function deleteVariantAction(
  _previous: DeleteVariantResult | undefined,
  formData: FormData,
): Promise<DeleteVariantResult | SessionEnded> {
  const session = await requireAdminAction();
  if (session === SESSION_ENDED) return SESSION_ENDED;
  const variantId = formData.get('variantId');
  if (typeof variantId !== 'string' || variantId === '') return { ok: false, code: 'not_found' };
  try {
    const { issueDeleted } = await deleteVariant(variantId);
    return { ok: true, issueDeleted };
  } catch (err) {
    if (err instanceof ConflictError) return { ok: false, code: 'conflict', reason: 'variant_published' };
    if (err instanceof NotFoundError) return { ok: false, code: 'not_found' };
    throw err;
  }
}
