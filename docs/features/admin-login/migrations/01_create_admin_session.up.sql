-- admin-login: Admin session records (feature ADR-0001, data-model.md).
-- STAGED — not a live migration. `implement` promotes it: declare `adminSession` in
-- src/modules/auth/infra/schema.ts, re-export it from src/shared/db/schema.ts, run
-- `npm run db:generate -- --name create_admin_session`, and check the generated
-- drizzle/NNNN_create_admin_session.sql matches this file (drizzle-kit omits IF NOT EXISTS).
CREATE TABLE IF NOT EXISTS "admin_session" (
	"id" uuid PRIMARY KEY NOT NULL,
	"token_hmac" text NOT NULL,
	"password_fingerprint" text NOT NULL,
	"signed_in_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "admin_session_token_hmac_uq" ON "admin_session" USING btree ("token_hmac");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "admin_session_expires_at_idx" ON "admin_session" USING btree ("expires_at");
