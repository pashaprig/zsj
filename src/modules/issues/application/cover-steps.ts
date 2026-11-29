/**
 * Cover steps shared by create, add-variant and replace: judge a picture by its header, make and write its
 * copies under a variant id and version, and remove copies written for a refused change (ADR-0002, ADR-0003).
 */
import { checkCoverHeader, type CoverReason } from '../domain/cover-rules';
import type { CoverProcessor, CoverStore } from './admin-ports';

/** null when the picture may be used, else the AC-03 reason (an absent or empty file is cover_required). */
export async function judgeCover(processor: CoverProcessor, bytes: Uint8Array | undefined): Promise<CoverReason | null> {
  if (!bytes || bytes.byteLength === 0) return 'cover_required';
  return checkCoverHeader(await processor.readHeader(bytes));
}

/** Processes the picture in the one-at-a-time queue and writes both copies. */
export async function storeCover(
  deps: { processor: CoverProcessor; coverStore: CoverStore },
  variantId: string,
  version: string,
  bytes: Uint8Array,
): Promise<void> {
  await deps.coverStore.write(variantId, version, await deps.processor.process(bytes));
}

/** Best-effort clean-up after a refusal; whatever stays behind is removed by the startup sweep. */
export async function discard(remove: () => Promise<void>): Promise<void> {
  try {
    await remove();
  } catch {
    // left for the startup sweep (ADR-0002)
  }
}
