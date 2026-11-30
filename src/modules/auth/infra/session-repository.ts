import { eq, gt, lte } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { StoredSession } from '../application/ports';
import { adminSession } from './schema';

/** Any Drizzle PostgreSQL client — node-postgres in the app, PGlite in tests. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SessionDb = PgDatabase<PgQueryResultHKT, any>;

/** admin_session access patterns (data-model.md): insert, delete by token, clean-up, warm-up read. */
export function createSessionRepository(db: SessionDb) {
  return {
    async insert(row: StoredSession): Promise<void> {
      await db.insert(adminSession).values(row);
    },
    async deleteByTokenHmac(tokenHmac: string): Promise<void> {
      await db.delete(adminSession).where(eq(adminSession.tokenHmac, tokenHmac));
    },
    async deleteExpired(now: Date): Promise<void> {
      await db.delete(adminSession).where(lte(adminSession.expiresAt, now));
    },
    async loadLive(now: Date): Promise<StoredSession[]> {
      return db.select().from(adminSession).where(gt(adminSession.expiresAt, now));
    },
  };
}

export type SessionRepository = ReturnType<typeof createSessionRepository>;
