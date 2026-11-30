# Audit — data-model issue-create (2026-11-29)

**Migrations are staged — not yet in the live `drizzle/` tree; `implement` promotes them.**

## Staged migrations

| Ordinal | Files | What it does |
|---|---|---|
| 01 | `docs/features/issue-create/migrations/01_create_issue.up.sql` + `.down.sql` | creates `issue`, `issue_number`, `issue_variant` with their PKs, FKs and four indexes; the down drops them in reverse |

One pair for the whole `issue` aggregate (three small tables, all new, no ALTER), matching one `npm run db:generate -- --name create_issue`.

**Promote-time hint:** drizzle-kit, sequential 4-digit tags. The journal ends at `0001_create_admin_session`, so the next is ≈ `0002_create_issue` + `drizzle/down/0002_create_issue.down.sql`. `implement` assigns the real number at promotion: another feature (article-search) may promote first.

## Conventions — detected and followed

Source: admin-login data-model (the repo's first table), the cover-archive read contract, architecture map §Conventions, CLAUDE.md DB, project ADR-0002.

- snake_case singular names; `uuid` PKs from the app (UUIDv7); no `CHECK` / trigger / DB `DEFAULT`; no audit columns; hard delete; drizzle-kit forward SQL + hand-written down.
- cover-archive's proposed names and types (`issue.year`, `number_low`, `number_high`; `issue_variant.issue_id`, `language`, `published_at`) and its three indexes are kept unchanged.

**Deliberate divergence (flagged):** `issue_number` has a composite PK (`year`, `number`) instead of a `uuid` id — a held number has no identity of its own and nothing refers to it (data-model.md §Conventions).

## Decisions made here (no open `<!-- TBD -->`)

- **`issue_number` table** for «no shared number» (AC-04), per sad.md §4 choice 7 — closes the gap cover-archive flagged (`UNIQUE (year, number_high)` alone lets №7 sit beside №7–8).
- **`cover_version uuid NOT NULL`**, a fresh `newId()` per write — closes cover-archive's Cover-reference `<!-- TBD -->`; a fresh id, not a counter, so two concurrent replacements never collide on file names.
- **FK delete actions:** `issue_number → issue` ON DELETE CASCADE (numbers are the Issue's identity); `issue_variant → issue` NO ACTION (a stray Issue delete can never take a Published variant with it, AC-10).
- **`published_at timestamptz NULL`** kept over a boolean (cover-archive left it open).

## Findings for downstream stages

1. **Delete must lock the Issue row before the variant row** (refines ADR-0006, does not contradict it). Locking only the variant lets two tabs delete an Issue's two variants at once, each seeing the other still there, leaving an Issue with no variant. Lock order Issue → variant; publish and replace lock only the variant, so no deadlock. A concurrent add-variant then waits on its FK check and fails with a foreign-key violation, to be mapped to `NotFoundError` «the Issue no longer exists» (sad.md flow 4). → `tasks` / `implement`: the delete use case and its integration test.
2. **Unique violations to map to `ConflictError`:** `issue_number_year_number_pk` and `issue_year_number_high_uq` (Issue exists, name the holder), `issue_variant_issue_language_uq` (language already has a variant). FK violation `issue_variant_issue_id_issue_id_fk` on insert → `NotFoundError`.
3. **cover-archive updated** (its data-model.md): the Cover reference row now names `cover_version` and the version-named files; the ER block gained `cover_version`; the «no shared number» note points at `issue_number`. Its sad.md Flow 7 / `cover-file-reader` task still describe in-place files — already tracked in this feature's sad.md §11.
4. **article-search** must create `article.variant_id → issue_variant(id)` and revert before this migration's down (noted in the down file).

## Drift

Domain layer found: `src/modules/issues/domain/issue-key.ts` (`IssueKey { year, low, high }`), `language.ts` (`Language = 'uk' | 'ru'`).

| Domain field | Column | Result |
|---|---|---|
| `IssueKey.year` | `issue.year` smallint | match |
| `IssueKey.low` | `issue.number_low` smallint | match |
| `IssueKey.high` | `issue.number_high` smallint | match |
| `Language` | `issue_variant.language` text | match (value set checked in domain, no `CHECK` by convention) |

No variant entity exists in `domain/` yet (`cover_version`, `published_at` arrive with `implement`) — not drift. No `_drift/` fixes proposed.

## Breaking changes

None: all three tables are new. No expand → backfill → contract needed.

## Seeds

None (no bootstrap or lookup data). Test fixtures — `seedIssue`, `seedIssueScale`, the QG-1 mixes — are listed in data-model.md §Test fixtures; no PII.

## Self-check

| Check | Result |
|---|---|
| Naming matches the repo | pass — snake_case singular, drizzle-kit index/constraint names (`*_uq`, `*_idx`, `*_pk`, `*_fk`) as in `admin_session` |
| Down reversibility | pass — 3 CREATE TABLE ↔ 3 DROP TABLE, 4 CREATE INDEX ↔ 4 DROP INDEX; FKs and PKs go with their tables |
| FK indexes | pass — `issue_number.issue_id` → `issue_number_issue_id_idx`; `issue_variant.issue_id` → leading column of `issue_variant_issue_language_uq` |
| Convention adherence | pass — one flagged divergence (composite PK on `issue_number`) |

Executed on PGlite 0.6: up applied twice (idempotent); №7 refused beside №7–8 (`issue_number_year_number_pk`); a second `ru` variant refused; deleting an Issue with a variant refused by the FK; deleting the variant then the Issue cascades the held numbers; the `publishedIn` query plans on `issue_variant_published_language_idx`; down applied twice leaves no table; up applies again. ER diagram: `mmdc` not installed — structural lint passed (cardinality glyphs `||--|{`, `type name [PK|FK]` attribute lines).

Next stage: `/sdd:api issue-create`.
