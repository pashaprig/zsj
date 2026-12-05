-- article-search: the Admin's preview of a Language variant, owned by `ingest` (ADR-0002, data-model.md).
-- One row per variant, removed with its Admin session or its variant.
-- STAGED — not a live migration. `implement` promotes it: declare `variantPreview` in
-- src/modules/ingest/infra/schema.ts (the FKs import only the `issueVariant` and `adminSession` table objects,
-- data-model.md «Cross-module foreign keys»), re-export it from src/shared/db/schema.ts, run
-- `npm run db:generate -- --name create_variant_preview`, and check the generated SQL matches this file.
CREATE TABLE IF NOT EXISTS "variant_preview" (
	"variant_id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"version" uuid NOT NULL,
	"document" jsonb NOT NULL,
	CONSTRAINT "variant_preview_variant_id_issue_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."issue_variant"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "variant_preview_session_id_admin_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."admin_session"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "variant_preview_session_id_idx" ON "variant_preview" USING btree ("session_id");
