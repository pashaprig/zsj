-- Reverts drizzle/0002_create_issue.sql (staged as docs/features/issue-create/migrations/01_create_issue.down.sql).
-- Every Issue, held number and Language variant is lost; the Cover files under COVERS_DIR stay on disk
-- and are removed by the startup sweep once the tables exist again (ADR-0002).
-- Revert article-search's migration first: its `article` table refers to issue_variant(id).
DROP INDEX IF EXISTS "issue_variant_published_language_idx";
DROP INDEX IF EXISTS "issue_variant_issue_language_uq";
DROP INDEX IF EXISTS "issue_number_issue_id_idx";
DROP INDEX IF EXISTS "issue_year_number_high_uq";
DROP TABLE IF EXISTS "issue_variant";
DROP TABLE IF EXISTS "issue_number";
DROP TABLE IF EXISTS "issue";
