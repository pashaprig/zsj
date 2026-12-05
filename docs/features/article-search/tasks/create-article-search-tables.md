---
id: T1
title: "Promote the three staged migrations and declare the seven tables in the issues, search and ingest schemas"
layer: "migration"
deps: []
blocks: ["T9", "T10", "T11", "T13"]
acs: ["AC-10", "AC-15b"]
files_hint: ["docs/features/article-search/migrations/", "src/modules/issues/infra/schema.ts", "src/modules/search/infra/schema.ts", "src/modules/ingest/infra/schema.ts", "src/shared/db/schema.ts", "drizzle/"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T1 — Promote the three staged migrations and declare the seven tables in the issues, search and ingest schemas

## Place in the sequence

- **Blocked by:** nothing — starts at once · **Blocks:** T9 — Write a variant's article set in the publish transaction and read published articles, tags and counts, T10 — Resolve article addresses and read the article page, its end lists and search cards, T11 — Store passages, count monthly searches and keep the per-address minute window, T13 — Upload a Word file into this session's preview and read the preview views · **Wave:** 1.
- **Lane:** own lane.
- **Unblocks outside this epic:** cover-archive T5 (archive read repository) is `blocked` until the live `article` table exists — tell the owner when this task lands so it can move to `todo`.

## Why (user story)

> **As a** Reader
> **I want** each article to have a stable, readable address that I can share and that search engines can show
> **So that** I and others can come back to the article later or arrive at it straight from a search engine
>
> — `spec.md §4, US-09, verbatim` · full text: [spec.md](../spec.md)

This task creates the storage every later task writes to; the `article_address` primary key is the database's own guarantee that an address is never given to another article, and `variant_preview`'s primary key holds «at most one preview per variant».

## Inlined context

> This feature adds seven tables in three modules (ADR-0001, ADR-0002):
>
> | Module | Tables | Staged migration |
> |---|---|---|
> | `issues` | `article`, `tag`, `article_tag`, `article_address` | `01_create_article` |
> | `search` | `passage`, `search_month` | `02_create_passage` |
> | `ingest` | `variant_preview` | `03_create_variant_preview` |
>
> — `data-model.md` intro, verbatim · full text: [data-model.md](../data-model.md)

> **Cross-module foreign keys.** `passage → article`, `variant_preview → issue_variant` and `variant_preview → admin_session` link tables owned by different modules. […] They are declared in the owning module's `infra/schema.ts` by importing only the referenced **table object** from the other module's `infra/schema.ts`. Each such import line carries `// eslint-disable-next-line no-restricted-imports -- schema-to-schema FK reference (data-model.md)`, the same sanctioned exception the schema barrel already uses. No repository or use-case code crosses modules this way.
>
> — `data-model.md` §Cross-module foreign keys, abridged · full text: [data-model.md](../data-model.md)

> - snake_case singular table names; drizzle-kit names for constraints and indexes (`*_pk`, `*_fk`, `*_uq`, `*_idx`).
> - `text` for strings. Length limits (title ≤ 70, description ≤ 160, slug ≤ 60) are checked in `domain/`. There is no `CHECK`, trigger or database `DEFAULT`; the database is plain storage.
> - drizzle-kit generates the forward SQL, and the `.down.sql` is written by hand. Migrations run in CI/CD, never at app boot.
>
> — `data-model.md` §Conventions followed, abridged · full text: [data-model.md](../data-model.md)

> **Hard rule:** Add a table in `src/modules/<m>/infra/schema.ts`, re-export it from `src/shared/db/schema.ts`, run `npm run db:generate`, then hand-write the pair `drizzle/down/<tag>.down.sql` (drizzle-kit is forward-only).
>
> — `CLAUDE.md` §Conventions, DB, abridged · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

Staged pairs (the contract; `implement` promotes them): `docs/features/article-search/migrations/01_create_article.{up,down}.sql`, `02_create_passage.{up,down}.sql`, `03_create_variant_preview.{up,down}.sql`.

| Table (module) | Columns (all NOT NULL unless noted) | Keys / indexes / FKs |
|---|---|---|
| `article` (issues) | `id` uuid, `variant_id` uuid, `position` integer, `title`, `slug`, `body` jsonb, `seo_title`, `seo_description` | PK `id` · `article_variant_position_uq` UNIQUE (`variant_id`, `position`) · FK → `issue_variant` NO ACTION |
| `tag` (issues) | `id` uuid, `language`, `key`, `name` | `tag_language_key_uq` UNIQUE (`language`, `key`) |
| `article_tag` (issues) | `article_id`, `tag_id` | PK (`article_id`, `tag_id`) · `article_tag_tag_id_idx` (`tag_id`, `article_id`) · FK → `article` CASCADE, → `tag` NO ACTION |
| `article_address` (issues) | `variant_id`, `slug`, `article_id` **NULL** | PK (`variant_id`, `slug`) · `article_address_article_id_idx` · FK → `issue_variant` NO ACTION, → `article` SET NULL |
| `passage` (search) | `id` uuid, `article_id`, `language`, `content`, `embedding` vector(512), `model` | `passage_article_id_idx` · FK → `article` CASCADE · **no vector index** |
| `search_month` (search) | `month` date, `searches` integer | PK `month` |
| `variant_preview` (ingest) | `variant_id` uuid, `session_id` uuid, `version` uuid, `document` jsonb | PK `variant_id` · `variant_preview_session_id_idx` · FK → `issue_variant` CASCADE, → `admin_session` CASCADE |

— `data-model.md` §Entities + §Indexes + `migrations/0{1,2,3}_*.up.sql`, abridged · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-10 — happy path

> **Given** the Admin is signed in and Issue №11 exists with its Russian Language variant and cover
> **When** the Admin uploads the Russian variant's Word file
> **Then** the Admin sees a preview of the articles the site found — for each its title, the beginning of its text and its length — in the order of the paper, and nothing is visible to Readers yet. The preview, with its corrections and tags, lasts only for the Admin's current Admin session — it is lost on sign-out or when the session ends; a variant has at most one preview, and uploading another file for it replaces the current preview
>
> — `spec.md §5, AC-10, verbatim` · full text: [spec.md](../spec.md)

### AC-15b — domain invariant (unique addresses)

> **Given** two articles of one Language variant have the same title (for example two «БРОНХИТ» letters in the same issue)
> **When** the Admin publishes the variant
> **Then** each article gets its own address, and no address ever leads to two articles or silently switches to a different article; an address that was ever published is never given to another article — a removed article's address stays «page not found» (AC-07), a renamed article's old address keeps leading to it, and a later article with the same title gets a different address
>
> — `spec.md §5, AC-15b, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Declare `article`, `tag`, `articleTag`, `articleAddress` in `src/modules/issues/infra/schema.ts` (names and definitions exactly as `01_create_article.up.sql`); re-export from `src/shared/db/schema.ts`; `npm run db:generate -- --name create_article`; diff the generated SQL against the staged up file.
- [ ] Declare `passage` (pgvector `vector(512)` column) and `searchMonth` in `src/modules/search/infra/schema.ts` — the FK imports only the `article` table object, with the eslint-disable line; re-export; `npm run db:generate -- --name create_passage`; diff.
- [ ] Declare `variantPreview` in `src/modules/ingest/infra/schema.ts` — FKs import only the `issueVariant` and `adminSession` table objects; re-export; `npm run db:generate -- --name create_variant_preview`; diff.
- [ ] Copy each staged `.down.sql` to `drizzle/down/<generated tag>.down.sql` (fix the tag name in its header comment).
- [ ] Extend a schema int test (pattern: `src/modules/issues/infra/schema.int.test.ts`) on `createTestDb()`: the tables, the indexes above, and the behaviours in Edge cases; revert the three migrations with their down files and re-apply.

## Edge cases

| Case | Behaviour |
|---|---|
| Generated SQL differs from the staged file (a name, an `ON DELETE`) | Fix the `schema.ts` declaration; the staged file is the contract |
| Second row with the same (`variant_id`, `slug`) in `article_address` | Insert fails on the primary key |
| Second `article` with the same (`variant_id`, `position`) | Insert fails on `article_variant_position_uq` |
| An `article` with register rows is deleted | Its rows stay, `article_id` becomes NULL |
| An `article` with passages and tags is deleted | Its `passage` and `article_tag` rows are deleted |
| An `admin_session` row is deleted | Its `variant_preview` rows are deleted |

## Definition of Done

- [ ] Three migrations generated in order; each generated SQL matches its staged up file in names and definitions
- [ ] They apply on `createTestDb()` and revert with the hand-written down files
- [ ] Schema int test covers every Edge case row; no index exists on `passage.embedding`
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
