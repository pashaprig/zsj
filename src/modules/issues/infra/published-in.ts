/**
 * «Published variant of language L» as one SQL condition (cover-archive sad.md §8, Visibility):
 * every public read uses this, never a copy and never post-filtering. The only place published_at is tested.
 */
import { and, eq, isNotNull, type SQL } from 'drizzle-orm';
import type { Language } from '../domain/language';
import { issueVariant } from './schema';

export function publishedIn(language: Language): SQL {
  return and(eq(issueVariant.language, language), isNotNull(issueVariant.publishedAt))!;
}

/** «Published variant» in any language (for reads that start from an id, e.g. search cards). */
export function publishedAnyLanguage(): SQL {
  return isNotNull(issueVariant.publishedAt);
}
