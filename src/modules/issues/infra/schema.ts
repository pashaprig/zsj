import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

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

/** One published article of a Language variant, in the order of the paper (data-model.md). */
export const article = pgTable(
  'article',
  {
    id: uuid('id').primaryKey(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => issueVariant.id),
    position: integer('position').notNull(),
    title: text('title').notNull(),
    slug: text('slug').notNull(),
    body: jsonb('body').notNull(),
    seoTitle: text('seo_title').notNull(),
    seoDescription: text('seo_description').notNull(),
  },
  (t) => [uniqueIndex('article_variant_position_uq').on(t.variantId, t.position)],
);

/** A tag in one content language. */
export const tag = pgTable(
  'tag',
  {
    id: uuid('id').primaryKey(),
    language: text('language').notNull(),
    key: text('key').notNull(),
    name: text('name').notNull(),
  },
  (t) => [uniqueIndex('tag_language_key_uq').on(t.language, t.key)],
);

/** Article-to-tag link. */
export const articleTag = pgTable(
  'article_tag',
  {
    articleId: uuid('article_id')
      .notNull()
      .references(() => article.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tag.id),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.tagId] }), index('article_tag_tag_id_idx').on(t.tagId, t.articleId)],
);

/** The address register: an address ever published is never reused (AC-15b, ADR-0006). */
export const articleAddress = pgTable(
  'article_address',
  {
    variantId: uuid('variant_id')
      .notNull()
      .references(() => issueVariant.id),
    slug: text('slug').notNull(),
    articleId: uuid('article_id').references(() => article.id, { onDelete: 'set null' }),
  },
  (t) => [primaryKey({ columns: [t.variantId, t.slug] }), index('article_address_article_id_idx').on(t.articleId)],
);
