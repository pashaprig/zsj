-- issue-create: the Issue aggregate — issue, issue_number (held numbers), issue_variant (data-model.md).
-- STAGED — not a live migration. `implement` promotes it: declare `issue`, `issueNumber` and `issueVariant` in
-- src/modules/issues/infra/schema.ts, re-export them from src/shared/db/schema.ts, run
-- `npm run db:generate -- --name create_issue`, and check the generated drizzle/NNNN_create_issue.sql matches
-- this file. drizzle-kit omits IF NOT EXISTS and adds the foreign keys as separate
-- `ALTER TABLE … ADD CONSTRAINT` statements; the names and definitions must be the same.
CREATE TABLE IF NOT EXISTS "issue" (
	"id" uuid PRIMARY KEY NOT NULL,
	"year" smallint NOT NULL,
	"number_low" smallint NOT NULL,
	"number_high" smallint NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "issue_number" (
	"year" smallint NOT NULL,
	"number" smallint NOT NULL,
	"issue_id" uuid NOT NULL,
	CONSTRAINT "issue_number_year_number_pk" PRIMARY KEY("year","number"),
	CONSTRAINT "issue_number_issue_id_issue_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."issue"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "issue_variant" (
	"id" uuid PRIMARY KEY NOT NULL,
	"issue_id" uuid NOT NULL,
	"language" text NOT NULL,
	"cover_version" uuid NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "issue_variant_issue_id_issue_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."issue"("id") ON DELETE no action ON UPDATE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "issue_year_number_high_uq" ON "issue" USING btree ("year","number_high");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "issue_number_issue_id_idx" ON "issue_number" USING btree ("issue_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "issue_variant_issue_language_uq" ON "issue_variant" USING btree ("issue_id","language");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "issue_variant_published_language_idx" ON "issue_variant" USING btree ("language","issue_id") WHERE "issue_variant"."published_at" is not null;
