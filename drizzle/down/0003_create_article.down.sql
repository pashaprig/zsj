-- Reverts 01_create_article.up.sql (promoted to drizzle/down/0003_create_article.down.sql).
-- Every published article, tag and registered address is lost; variants keep published_at, so revert
-- article-search entirely (and re-publish) rather than this file alone.
-- Revert 02_create_passage and 03_create_variant_preview first: `passage` refers to article(id).
DROP INDEX IF EXISTS "article_address_article_id_idx";
DROP INDEX IF EXISTS "article_tag_tag_id_idx";
DROP INDEX IF EXISTS "tag_language_key_uq";
DROP INDEX IF EXISTS "article_variant_position_uq";
DROP TABLE IF EXISTS "article_address";
DROP TABLE IF EXISTS "article_tag";
DROP TABLE IF EXISTS "tag";
DROP TABLE IF EXISTS "article";
