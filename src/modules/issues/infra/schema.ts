import { sql } from 'drizzle-orm';
import { index, pgTable, primaryKey, smallint, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/** One Issue of the newspaper: year + number(s) (data-model.md). */
export const issue = pgTable(
  'issue',
  {
    id: uuid('id').primaryKey(),
    year: smallint('year').notNull(),
    numberLow: smallint('number_low').notNull(),
    numberHigh: smallint('number_high').notNull(),
  },
  (t) => [uniqueIndex('issue_year_number_high_uq').on(t.year, t.numberHigh)],
);

/** One number an Issue holds — one for a single issue, two for a double issue (AC-04). */
export const issueNumber = pgTable(
  'issue_number',
  {
    year: smallint('year').notNull(),
    number: smallint('number').notNull(),
    issueId: uuid('issue_id')
      .notNull()
      .references(() => issue.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.year, t.number] }), index('issue_number_issue_id_idx').on(t.issueId)],
);

/** The uk or ru Language variant of an Issue, with its Cover version and publication marker. */
export const issueVariant = pgTable(
  'issue_variant',
  {
    id: uuid('id').primaryKey(),
    issueId: uuid('issue_id')
      .notNull()
      .references(() => issue.id),
    language: text('language').notNull(),
    coverVersion: uuid('cover_version').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('issue_variant_issue_language_uq').on(t.issueId, t.language),
    index('issue_variant_published_language_idx')
      .on(t.language, t.issueId)
      .where(sql`${t.publishedAt} is not null`),
  ],
);
