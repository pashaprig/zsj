-- Reverts 02_create_passage.up.sql (promoted to drizzle/down/NNNN_create_passage.down.sql).
-- Every passage and its vector is lost (published articles stop appearing in search until re-published,
-- which re-embeds them), and this month's search count restarts at zero.
DROP INDEX IF EXISTS "passage_article_id_idx";
DROP TABLE IF EXISTS "search_month";
DROP TABLE IF EXISTS "passage";
