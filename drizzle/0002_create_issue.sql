CREATE TABLE "issue" (
	"id" uuid PRIMARY KEY NOT NULL,
	"year" smallint NOT NULL,
	"number_low" smallint NOT NULL,
	"number_high" smallint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "issue_number" (
	"year" smallint NOT NULL,
	"number" smallint NOT NULL,
	"issue_id" uuid NOT NULL,
	CONSTRAINT "issue_number_year_number_pk" PRIMARY KEY("year","number")
);
--> statement-breakpoint
CREATE TABLE "issue_variant" (
	"id" uuid PRIMARY KEY NOT NULL,
	"issue_id" uuid NOT NULL,
	"language" text NOT NULL,
	"cover_version" uuid NOT NULL,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "issue_number" ADD CONSTRAINT "issue_number_issue_id_issue_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."issue"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_variant" ADD CONSTRAINT "issue_variant_issue_id_issue_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."issue"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "issue_year_number_high_uq" ON "issue" USING btree ("year","number_high");--> statement-breakpoint
CREATE INDEX "issue_number_issue_id_idx" ON "issue_number" USING btree ("issue_id");--> statement-breakpoint
CREATE UNIQUE INDEX "issue_variant_issue_language_uq" ON "issue_variant" USING btree ("issue_id","language");--> statement-breakpoint
CREATE INDEX "issue_variant_published_language_idx" ON "issue_variant" USING btree ("language","issue_id") WHERE "issue_variant"."published_at" is not null;