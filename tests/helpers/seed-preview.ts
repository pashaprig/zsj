import { variantPreview } from '@/shared/db/schema';
import { newId } from '@/shared/ids';
import type { SeedDb } from './seed-issues';

/** A tiny preview document (jsonb shape of ingest's PreviewDocument): two included articles, nothing matched. */
export const SEEDED_PREVIEW_DOCUMENT = {
  language: 'ru' as const,
  paragraphs: [
    { kind: 'paragraph' as const, text: 'Seeded text one.' },
    { kind: 'paragraph' as const, text: 'Seeded text two.' },
  ],
  articles: [
    {
      ref: 'a1',
      title: 'Seeded title one',
      body: [{ kind: 'paragraph' as const, text: 'Seeded text one.' }],
      tags: [] as string[],
      seoTitle: 'Seeded title one — ЗОЖ',
      seoDescription: 'Seeded text one.',
      fragment: false,
      excluded: false,
      match: null,
    },
    {
      ref: 'a2',
      title: 'Seeded title two',
      body: [{ kind: 'paragraph' as const, text: 'Seeded text two.' }],
      tags: [] as string[],
      seoTitle: 'Seeded title two — ЗОЖ',
      seoDescription: 'Seeded text two.',
      fragment: false,
      excluded: false,
      match: null,
    },
  ],
  removed: [] as Array<{ articleId: string; title: string }>,
};

export type SeedPreviewInput = { variantId: string; sessionId: string; document?: unknown; version?: string };

/** Insert (or replace) the variant's preview row directly; returns the version written (data-model.md §Test fixtures). */
export async function seedPreview(db: SeedDb, input: SeedPreviewInput): Promise<{ version: string }> {
  const version = input.version ?? newId();
  const row = { variantId: input.variantId, sessionId: input.sessionId, version, document: input.document ?? SEEDED_PREVIEW_DOCUMENT };
  await db
    .insert(variantPreview)
    .values(row)
    .onConflictDoUpdate({ target: variantPreview.variantId, set: { sessionId: row.sessionId, version, document: row.document } });
  return { version };
}
