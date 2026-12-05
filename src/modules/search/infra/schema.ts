import { date, index, integer, pgTable, text, uuid, vector } from 'drizzle-orm/pg-core';
// eslint-disable-next-line no-restricted-imports -- schema-to-schema FK reference (data-model.md)
import { article } from '@/modules/issues/infra/schema';

/** A searchable passage of a published article with its embedding (no vector index at launch). */
export const passage = pgTable(
  'passage',
  {
    id: uuid('id').primaryKey(),
    articleId: uuid('article_id')
      .notNull()
      .references(() => article.id, { onDelete: 'cascade' }),
    language: text('language').notNull(),
    content: text('content').notNull(),
    embedding: vector('embedding', { dimensions: 512 }).notNull(),
    model: text('model').notNull(),
  },
  (t) => [index('passage_article_id_idx').on(t.articleId)],
);

/** Number of searches made in a calendar month. */
export const searchMonth = pgTable('search_month', {
  month: date('month').primaryKey(),
  searches: integer('searches').notNull(),
});
