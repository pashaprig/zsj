'use server';

import { redirect } from 'next/navigation';
import { correctPreview as correct, type CorrectResult } from '@/modules/ingest/server';
import { adminAction, type SessionEnded } from '../../../../_lib/guard';
import { listAddress } from '../../../_lib/list-address';

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
};

/**
 * One row correction of the preview (SCR-09, AC-11): the Admin session first (AC-16), then the ingest use
 * case, which applies it at once and answers with the new version. A changed preview goes back to the page
 * with `?notice=stale`; a variant deleted meanwhile goes to the list of Issues (SCR-07).
 */
export async function correctPreview(
  _previous: CorrectResult | undefined,
  formData: FormData,
): Promise<CorrectResult | SessionEnded> {
  return adminAction(async (session) => {
    const variantId = text(formData, 'variantId');
    const issueKey = text(formData, 'issueKey');
    const lang = text(formData, 'lang');
    const op = text(formData, 'op');
    const ref = text(formData, 'ref');
    if (ref === '' || (op !== 'join_previous' && op !== 'exclude')) return { ok: false, code: 'not_found' } as const;

    const result = await correct({
      variantId,
      sessionId: session.id,
      version: text(formData, 'version'),
      correction: op === 'join_previous' ? { op, ref } : { op, ref, excluded: text(formData, 'excluded') === '1' },
    });
    if (!result.ok && result.code === 'conflict' && result.reason === 'preview_changed')
      redirect(`/admin/issues/${issueKey}/${lang}/articles?notice=stale`);
    if (!result.ok && result.code === 'not_found') redirect(listAddress({ at: issueKey, error: 'variant_gone' }));
    return result;
  });
}
