/** variant_preview on Drizzle (data-model.md access patterns, ADR-0002): found by (variant, session), replaced by upsert. */
import { and, eq } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { newId } from '@/shared/ids';
import type { PreviewStore } from '../application/ports';
import type { PreviewDocument } from '../domain/preview-document';
import { variantPreview } from './schema';

/** Any Drizzle PostgreSQL client — node-postgres in the app, PGlite in tests. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PreviewDb = PgDatabase<PgQueryResultHKT, any>;

export function createPreviewStore(db: PreviewDb): PreviewStore {
  const mine = (variantId: string, sessionId: string) =>
    and(eq(variantPreview.variantId, variantId), eq(variantPreview.sessionId, sessionId));

  const store: PreviewStore = {
    async get(variantId, sessionId) {
      const [row] = await db.select().from(variantPreview).where(mine(variantId, sessionId));
      return row ? { version: row.version, document: row.document as PreviewDocument } : null;
    },

    async put(variantId, sessionId, document) {
      const version = newId();
      await db
        .insert(variantPreview)
        .values({ variantId, sessionId, version, document })
        .onConflictDoUpdate({ target: variantPreview.variantId, set: { sessionId, version, document } });
      return version;
    },

    async update(variantId, sessionId, version, document) {
      const next = newId();
      const rows = await db
        .update(variantPreview)
        .set({ version: next, document })
        .where(and(mine(variantId, sessionId), eq(variantPreview.version, version)))
        .returning({ version: variantPreview.version });
      return rows.length === 0 ? 'stale' : next;
    },

    async delete(variantId, sessionId) {
      await db.delete(variantPreview).where(mine(variantId, sessionId));
    },

    within(tx) {
      const { get, delete: remove } = createPreviewStore(tx as PreviewDb);
      return { get, delete: remove };
    },
  };
  return store;
}
