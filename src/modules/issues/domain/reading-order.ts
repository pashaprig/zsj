/** End-of-article list orders (AC-08, AC-09). Pure. */

/** Every other position, starting after the current one and wrapping to the start; never the current one. */
export function moreFromIssue<T>(positionsInPaperOrder: readonly T[], currentPosition: T): T[] {
  const at = positionsInPaperOrder.indexOf(currentPosition);
  if (at < 0) return [...positionsInPaperOrder];
  return [...positionsInPaperOrder.slice(at + 1), ...positionsInPaperOrder.slice(0, at)];
}

export type SimilarCandidate = { sharedTags: number; year: number; numberHigh: number };

/** Most shared tags first, then the newer issue (year, then higher number); keeps `limit`. */
export function rankSimilar<T extends SimilarCandidate>(candidates: readonly T[], limit = 5): T[] {
  return [...candidates]
    .sort((a, b) => b.sharedTags - a.sharedTags || b.year - a.year || b.numberHigh - a.numberHigh)
    .slice(0, limit);
}
