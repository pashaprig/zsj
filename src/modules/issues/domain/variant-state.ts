/**
 * The per-language state shown in the Admin list (AC-05, AC-07): no variant (neutral, not an error),
 * no articles yet, or published with its article count.
 */
export type VariantState =
  | { state: 'none' }
  | { state: 'no_articles'; variantId: string; coverVersion: string }
  | { state: 'published'; variantId: string; coverVersion: string; articleCount: number };

export function variantState(
  variant: { id: string; coverVersion: string; publishedAt: Date | null } | undefined,
  articleCount: number,
): VariantState {
  if (!variant) return { state: 'none' };
  if (variant.publishedAt === null) {
    return { state: 'no_articles', variantId: variant.id, coverVersion: variant.coverVersion };
  }
  return { state: 'published', variantId: variant.id, coverVersion: variant.coverVersion, articleCount };
}
