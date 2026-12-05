-- article-search: the published article set of a variant, owned by `issues` — article, tag, article_tag,
-- article_address (the address register, ADR-0006) (data-model.md).
-- STAGED — not a live migration. `implement` promotes it: declare `article`, `tag`, `articleTag` and
-- `articleAddress` in src/modules/issues/infra/schema.ts, re-export them from src/shared/db/schema.ts, run
-- `npm run db:generate -- --name create_article`, and check the generated drizzle/NNNN_create_article.sql matches
-- this file. drizzle-kit omits IF NOT EXISTS and adds the foreign keys as separate
-- `ALTER TABLE … ADD CONSTRAINT` statements; the names and definitions must be the same.
CREATE TABLE IF NOT EXISTS "article" (
	"id" uuid PRIMARY KEY NOT NULL,
	"variant_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"body" jsonb NOT NULL,
	"seo_title" text NOT NULL,
	"seo_description" text NOT NULL,
	CONSTRAINT "article_variant_id_issue_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."issue_variant"("id") ON DELETE no action ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tag" (
	"id" uuid PRIMARY KEY NOT NULL,
	"language" text NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "article_tag" (
	"article_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	CONSTRAINT "article_tag_article_id_tag_id_pk" PRIMARY KEY("article_id","tag_id"),
	CONSTRAINT "article_tag_article_id_article_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."article"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "article_tag_tag_id_tag_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."tag"("id") ON DELETE no action ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "article_address" (
	"variant_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"article_id" uuid,
	CONSTRAINT "article_address_variant_id_slug_pk" PRIMARY KEY("variant_id","slug"),
	CONSTRAINT "article_address_variant_id_issue_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."issue_variant"("id") ON DELETE no action ON UPDATE no action,
	CONSTRAINT "article_address_article_id_article_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."article"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "article_variant_position_uq" ON "article" USING btree ("variant_id","position");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "tag_language_key_uq" ON "tag" USING btree ("language","key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "article_tag_tag_id_idx" ON "article_tag" USING btree ("tag_id","article_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "article_address_article_id_idx" ON "article_address" USING btree ("article_id");
