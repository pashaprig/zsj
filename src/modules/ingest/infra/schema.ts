import { index, jsonb, pgTable, uuid } from 'drizzle-orm/pg-core';
// eslint-disable-next-line no-restricted-imports -- schema-to-schema FK reference (data-model.md)
import { adminSession } from '@/modules/auth/infra/schema';
// eslint-disable-next-line no-restricted-imports -- schema-to-schema FK reference (data-model.md)
import { issueVariant } from '@/modules/issues/infra/schema';

/** The Admin's preview of a Language variant: at most one per variant, lasts as long as the Admin session. */
export const variantPreview = pgTable(
  'variant_preview',
  {
    variantId: uuid('variant_id')
      .primaryKey()
      .references(() => issueVariant.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => adminSession.id, { onDelete: 'cascade' }),
    version: uuid('version').notNull(),
    document: jsonb('document').notNull(),
  },
  (t) => [index('variant_preview_session_id_idx').on(t.sessionId)],
);
