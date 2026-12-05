-- article-search: search passages with their vectors and the monthly search count, owned by `search`
-- (ADR-0004, ADR-0005, data-model.md). Needs 01_create_article (passage → article) and pgvector (0000_init).
-- STAGED — not a live migration. `implement` promotes it: declare `passage` and `searchMonth` in
-- src/modules/search/infra/schema.ts (the FK imports only the `article` table object from issues' schema.ts,
-- data-model.md «Cross-module foreign keys»), re-export them from src/shared/db/schema.ts, run
-- `npm run db:generate -- --name create_passage`, and check the generated SQL matches this file.
-- No vector index on purpose: search is an exact scan at launch (owner decision 2026-12-05); partial HNSW
-- indexes per language come in a later migration at the sad.md §7 threshold.
CREATE TABLE IF NOT EXISTS "passage" (
	"id" uuid PRIMARY KEY NOT NULL,
	"article_id" uuid NOT NULL,
	"language" text NOT NULL,
	"content" text NOT NULL,
	"embedding" vector(512) NOT NULL,
	"model" text NOT NULL,
	CONSTRAINT "passage_article_id_article_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."article"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "search_month" (
	"month" date PRIMARY KEY NOT NULL,
	"searches" integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "passage_article_id_idx" ON "passage" USING btree ("article_id");
