import { index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/** One open Admin session in one browser (data-model.md, feature ADR-0001). */
export const adminSession = pgTable(
  'admin_session',
  {
    id: uuid('id').primaryKey(),
    tokenHmac: text('token_hmac').notNull(),
    passwordFingerprint: text('password_fingerprint').notNull(),
    signedInAt: timestamp('signed_in_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex('admin_session_token_hmac_uq').on(t.tokenHmac),
    index('admin_session_expires_at_idx').on(t.expiresAt),
  ],
);
