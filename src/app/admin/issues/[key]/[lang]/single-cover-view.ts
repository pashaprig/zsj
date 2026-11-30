import type { CoverReason } from '@/modules/issues';
import type { UploadOutcome } from '../../../_components/admin-form';
import { ADMIN_STRINGS } from '../../../_lib/strings';

/** What SCR-03 / SCR-04 show for an upload outcome: the picture's reason, a taken language, a failure. */
export function singleCoverView(outcome: UploadOutcome<unknown> | undefined) {
  let cover: CoverReason | null = null;
  let takenVariantId: string | null = null;
  let failure: string | null = null;
  if (outcome?.kind === 'invalid') {
    if (outcome.tooLarge) failure = ADMIN_STRINGS.form.tooLarge;
    cover = (outcome.covers[0]?.reason as CoverReason | undefined) ?? null;
  } else if (outcome?.kind === 'conflict') {
    const id = outcome.details.variant_id;
    if (typeof id === 'string') takenVariantId = id;
    else failure = ADMIN_STRINGS.form.failed;
  } else if (outcome?.kind === 'error') {
    failure = ADMIN_STRINGS.form.failed;
  }
  return { cover, takenVariantId, failure };
}
