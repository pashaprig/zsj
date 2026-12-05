import { sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { MonthlyCount } from '../application/ports';

/** Any Drizzle PostgreSQL client — node-postgres in the app, PGlite in tests. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SearchDb = PgDatabase<PgQueryResultHKT, any>;

/** One atomic increment-if-below-limit per search (ADR-0005). */
export function createMonthlyCount(db: SearchDb): MonthlyCount {
  return {
    async tryCount(month, limit) {
      const res = await db.execute(sql`
        INSERT INTO search_month (month, searches) VALUES (${month}, 1)
        ON CONFLICT (month) DO UPDATE SET searches = search_month.searches + 1
        WHERE search_month.searches < ${limit}
        RETURNING searches`);
      return (res as unknown as { rows: unknown[] }).rows.length > 0;
    },
  };
}
