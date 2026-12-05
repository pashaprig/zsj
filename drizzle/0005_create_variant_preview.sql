CREATE TABLE "variant_preview" (
	"variant_id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"version" uuid NOT NULL,
	"document" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "variant_preview" ADD CONSTRAINT "variant_preview_variant_id_issue_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."issue_variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant_preview" ADD CONSTRAINT "variant_preview_session_id_admin_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."admin_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "variant_preview_session_id_idx" ON "variant_preview" USING btree ("session_id");