-- Reverts 03_create_variant_preview.up.sql (promoted to drizzle/down/0005_create_variant_preview.down.sql).
-- Every open preview is lost; the Admin uploads the Word file again.
DROP INDEX IF EXISTS "variant_preview_session_id_idx";
DROP TABLE IF EXISTS "variant_preview";
