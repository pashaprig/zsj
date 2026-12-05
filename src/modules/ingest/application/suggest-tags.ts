import type { Language } from '@/modules/issues';
import { NotFoundError } from '@/shared/errors';
import type { VariantLookup } from './ports';

export type SuggestDeps = {
  variants: VariantLookup;
  tags: { tagSuggestions(language: Language, text: string): Promise<string[]> };
};

/** Tags already used on articles of the variant's language that match the typed text (AC-13b). */
export async function suggestTags(input: { variantId: string; text: string }, deps: SuggestDeps): Promise<string[]> {
  const variant = await deps.variants.variantById(input.variantId);
  if (!variant) throw new NotFoundError('Variant not found');
  if (input.text.trim() === '') return [];
  return deps.tags.tagSuggestions(variant.language, input.text);
}
