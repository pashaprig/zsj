# Audit — data-model article-search (2026-12-05)

**The migrations are staged. They are not yet in the live `drizzle/` tree; `implement` promotes them.**

## Staged migrations

| Ordinal | Files | What it does |
|---|---|---|
| 01 | `docs/features/article-search/migrations/01_create_article.up.sql` + `.down.sql` | `issues`: creates `article`, `tag`, `article_tag` and `article_address` with 4 indexes |
| 02 | `docs/features/article-search/migrations/02_create_passage.up.sql` + `.down.sql` | `search`: creates `passage` (`vector(512)`) and `search_month` with 1 index. There is no vector index on purpose |
| 03 | `docs/features/article-search/migrations/03_create_variant_preview.up.sql` + `.down.sql` | `ingest`: creates `variant_preview` with 1 index |

There is one pair per owning module, in FK order (02 references 01). Each pair matches one `npm run db:generate -- --name …` after that module's `schema.ts` is declared, so `tasks` can attach one pair to each module's first persistence task.

**Promote-time hint:** drizzle-kit uses sequential 4-digit tags. The journal ends at `0002_create_issue`, so the next tags are about `0003_create_article`, `0004_create_passage` and `0005_create_variant_preview`, each with its `drizzle/down/NNNN_*.down.sql`. `implement` assigns the real numbers at promotion and keeps this order.

## Conventions — detected and followed

Sources: the live `drizzle/0000–0002` migrations and `src/modules/{auth,issues}/infra/schema.ts`, the issue-create and admin-login data-models, architecture map §Conventions, CLAUDE.md DB, and project ADR-0002.

- snake_case singular names; drizzle-kit constraint and index names; `uuid` PKs from the app; `text` strings; no `CHECK`, trigger or DB `DEFAULT`; no audit columns; hard delete; `timestamptz` only for domain times; forward SQL from drizzle-kit and a hand-written down.
- The cover-archive read contract is kept unchanged: `article (id, variant_id, position integer, title, slug)` and `article_variant_position_uq`. cover-archive's data-model needs no update.

**Flagged deliberate divergences:**
1. **Natural PKs** where rows have no identity and nothing refers to them, following the `issue_number` precedent: `article_tag (article_id, tag_id)`, `article_address (variant_id, slug)`, `search_month (month)` and `variant_preview (variant_id)` (one preview per variant, AC-10).
2. **First `jsonb` columns** (`article.body`, `variant_preview.document`) and the **first `vector` column** (`passage.embedding`). ADR-0002, sad.md §8 and ADR-0004 chose these.
3. **Cross-module FKs** (`passage → article`, `variant_preview → issue_variant`, `variant_preview → admin_session`). Each is declared by importing only the referenced table object between `infra/schema.ts` files, with a per-line `eslint-disable-next-line no-restricted-imports` and a reason, the same way as the schema barrel. This closes the open point in ADR-0002 «Negative».
4. **`passage.language`** is copied from the variant so a search can filter without joins. It never changes because an article never changes variant.

## Decisions made here (no open `<!-- TBD -->`)

- **Exact vector scan, no approximate index** (owner, 2026-12-05). There are about 14 000 passages per language at launch. Two partial HNSW indexes per language come as a separate migration at the sad.md §7 threshold. This closes the open point in ADR-0004 («whether an approximate index is needed, and the exact vector column type»): the column is `vector(512)`, and `halfvec` stays the later storage option.
- **Address register removal = `article_id` NULL** through `ON DELETE SET NULL`. Deleting an unmatched article marks its addresses removed without extra code.
- **Tags are append-only.** A tag left without articles is never deleted. Suggestions require at least one `article_tag` row. This avoids an orphan sweep racing with another variant's publish and keeps «the first saved spelling» permanent.
- **Preview version is a `uuid`, not a counter.** A fresh `newId()` is written on every write, including a replacing upload, so a stale tab can never match a new preview's version. This refines ADR-0002's «version number». The behaviour stays the same: a stale correction is refused.
- **Monthly count** is one `INSERT … ON CONFLICT … DO UPDATE … WHERE searches < $limit RETURNING`. A returned row means counted (ADR-0005).
- **FK delete actions:** variant → articles and register: NO ACTION (a Published variant is never deleted). article → article_tag and passage: CASCADE. article → article_address: SET NULL. variant and admin_session → variant_preview: CASCADE.

## Findings for downstream stages

1. **Two-phase position update in a replacement.** `article_variant_position_uq` is not deferrable, so the `issues` writer first sets `position = -position` for the kept articles, then writes their final positions (verified on PGlite). → `tasks` / `implement`: the `replaceArticleSet` task and its test.
2. **Write order inside the publish transaction:** `issues` writer (delete unmatched → cascades their tags and passages and nulls their register rows; update/insert articles; register rows; tags with `ON CONFLICT DO NOTHING`), then the `search` writer (delete the remaining passages of the variant's articles, insert the new ones), then `published_at`.
3. **Unique violations to map:** `article_address_variant_id_slug_pk` and `article_variant_position_uq` inside publish mean a bug or a race. They roll back as «publishing failed» (AC-14), never shown raw. `tag_language_key_uq` is avoided by `ON CONFLICT DO NOTHING`. An FK violation `variant_preview_variant_id_issue_variant_id_fk` on upload means the variant is gone → `NotFoundError`.
4. **Down order:** 03 → 02 → 01, and article-search's 01 before issue-create's `0002` down (that down file already says so). Reverting 01 alone leaves variants with `published_at` set but no articles, so revert the feature as a whole.
5. **ESLint:** the per-line disable comment for schema-to-schema imports must pass the existing `no-restricted-imports` rule. `implement` checks `npm run lint` after declaring `search` and `ingest` schemas.

## Drift

Domain layer found: `src/modules/issues/domain/language.ts` (`Language = 'uk' | 'ru'`), `issue-key.ts`, and `application/admin-ports.ts` (`VariantRecord.publishedAt`). These match `tag.language`, `passage.language` and `issue_variant.published_at`. No article, tag, passage or preview entity exists in any `domain/` yet; `search` and `ingest` domains are empty, and `implement` creates them. That is not drift. No `_drift/` fixes are proposed.

## Breaking changes

None. All seven tables are new, and no existing table is altered. No expand → backfill → contract is needed.

## Seeds

There are none (no bootstrap or lookup data). Test fixtures (`seedArticles`, `seedPreview`, the visibility mix, the replacement scenarios and the QG-3 marker question) are listed in data-model.md §Test fixtures and contain no PII.

## Self-check

| Check | Result |
|---|---|
| Naming matches the repo | pass. snake_case singular; drizzle-kit names (`*_pk`, `*_fk`, `*_uq`, `*_idx`) as in `0001`/`0002` |
| Down reversibility | pass. 7 CREATE TABLE ↔ 7 DROP TABLE; 6 CREATE INDEX ↔ 6 DROP INDEX; PKs and FKs drop with their tables |
| FK indexes | pass. `article.variant_id` → `article_variant_position_uq` (leading); `article_tag.article_id` → PK (leading); `article_tag.tag_id` → `article_tag_tag_id_idx`; `article_address.variant_id` → PK (leading); `article_address.article_id` → `article_address_article_id_idx`; `passage.article_id` → `passage_article_id_idx`; `variant_preview.variant_id` → PK; `variant_preview.session_id` → `variant_preview_session_id_idx` |
| Convention adherence | pass. 4 flagged divergences above, each traced to a precedent or an ADR |

**Executed on PGlite 0.6 + pgvector** after the live `0000–0002`. Each up was applied twice (idempotent). The following behaved as designed:
- A duplicate position, a reused slug in a variant and a duplicate article tag were refused.
- A second spelling of a tag inserted nothing.
- A 2-dimension vector was refused.
- The exact `DISTINCT ON (article_id)` cosine query returned one best passage per article.
- The two-phase position swap committed.
- Deleting an article nulled its register rows and cascaded its tags and passages.
- The monthly increment with limit 3 gave `1,1,1,0`.
- An upsert replaced the preview. Deleting the session, and deleting an unpublished variant, each removed the preview.
- Deleting a variant with articles was refused.
- Address resolution plans on `article_address_variant_id_slug_pk`.
- Downs applied twice (03 → 02 → 01) and then issue-create's down left only `admin_session`. Re-up applied cleanly.

ER diagram: `mmdc` is not installed. The structural lint passed (cardinality glyphs and `type name [PK|FK|PK, FK]` attribute lines).

Next stage: `/sdd:api article-search`.
