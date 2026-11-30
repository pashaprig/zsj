-- Reverts 01_create_admin_session.up.sql (promoted to drizzle/down/NNNN_create_admin_session.down.sql).
-- Every open Admin session is lost; the Admin signs in again after re-applying.
DROP INDEX IF EXISTS "admin_session_expires_at_idx";
DROP INDEX IF EXISTS "admin_session_token_hmac_uq";
DROP TABLE IF EXISTS "admin_session";
