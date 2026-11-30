/**
 * The delete rule (AC-09, AC-10): a variant may go only while none of its articles are published —
 * Readers' links must keep working — and the last variant takes its Issue with it.
 */

/** A published variant (its articles are readable) is never deleted. */
export function canDelete(variant: { publishedAt: Date | null }): boolean {
  return variant.publishedAt === null;
}

/** The Issue goes when no variant is left. */
export function deletesIssue(remainingVariants: number): boolean {
  return remainingVariants === 0;
}
