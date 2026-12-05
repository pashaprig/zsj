CREATE TABLE "passage" (
	"id" uuid PRIMARY KEY NOT NULL,
	"article_id" uuid NOT NULL,
	"language" text NOT NULL,
	"content" text NOT NULL,
	"embedding" vector(512) NOT NULL,
	"model" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search_month" (
	"month" date PRIMARY KEY NOT NULL,
	"searches" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "passage" ADD CONSTRAINT "passage_article_id_article_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."article"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "passage_article_id_idx" ON "passage" USING btree ("article_id");