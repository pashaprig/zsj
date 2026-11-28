CREATE TABLE "admin_session" (
	"id" uuid PRIMARY KEY NOT NULL,
	"token_hmac" text NOT NULL,
	"password_fingerprint" text NOT NULL,
	"signed_in_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "admin_session_token_hmac_uq" ON "admin_session" USING btree ("token_hmac");--> statement-breakpoint
CREATE INDEX "admin_session_expires_at_idx" ON "admin_session" USING btree ("expires_at");