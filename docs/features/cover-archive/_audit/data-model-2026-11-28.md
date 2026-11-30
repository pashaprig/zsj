# data-model audit — cover-archive — 2026-11-28

Size S, route quick (from `.size` / `.route`). Mode: greenfield (no tables exist; `drizzle/0000_init.sql` only enables pgvector).

## Outcome

- **No schema change, zero staged migrations.** cover-archive is read-only (sad.md §1, §5). Every table it reads is owned by issue-create (`issue`, `issue_variant`, Cover) or article-search (`article`, the publication marker on `issue_variant`). Owner decision, 2026-11-28: those features' `data-model` stages create the tables and indexes, and `data-model.md` records the archive's read contract as their input.
- Nothing was written under `docs/features/cover-archive/migrations/`, and nothing into the live `drizzle/` tree.
- Promote-time hint, for the owners: drizzle-kit sequential naming `drizzle/NNNN_<name>.sql` plus a hand-written `drizzle/down/NNNN_<name>.down.sql`. The next number is about `0001`. `implement` assigns the real number at promotion.

## Conventions derived

| Topic | Source | Applied |
|---|---|---|
| Tool / naming of migrations | architecture map §Conventions (Migrations), project ADR-0002 | drizzle-kit, forward SQL + hand-written down. No files produced here |
| PK | architecture map §Conventions (IDs) | `uuid`, app-generated UUIDv7 |
| Table / column naming | no signal (no tables yet) | snake_case singular, **proposed**. issue-create's data-model confirms it |
| Audit columns, delete strategy, `CHECK` | no signal | not imposed; not read by the archive, so left to the owners |
| Business rules | architecture map: «the DB is dumb storage» | year range, number range and language set are checked in `domain/`. They are not proposed as `CHECK`s |

## Self-check

| Check | Result |
|---|---|
| Naming matches the repo | pass — the repo has no tables yet; the names are flagged as a proposal |
| Down reversibility | N/A — no migrations |
| FK indexes | pass — `issue_variant.issue_id` and `article.variant_id` each lead a UNIQUE index |
| Convention adherence | pass — no divergence from the architecture map |
| ER diagram | structural lint pass (no `mmdc` installed) |

## Drift

None. `src/modules/*/domain` and `infra` are empty, so there are no fields or columns to compare.

## Open items (`<!-- TBD -->`) and inputs for other features

- **Cover reference** (`issue_variant`): a stored path column, or a fixed path under `COVERS_DIR`? This is decided by issue-create's design, together with the module that owns Covers (sad.md §11). The archive needs a Cover findable by (language, issue key, size) and overwritten in place.
- **«No shared number» between single and double issues** (issue-create AC-04): UNIQUE (`year`, `number_high`) does not cover №7 next to №7–8. issue-create enforces it, either in `domain/` or with a DB constraint.
- **Publication marker type**: `published_at timestamptz NULL` is proposed. A boolean also works; the archive only tests «is published». article-search decides.
- **Unpublished article rows**: the archive assumes `article` holds only Published sets (the preview lives in the Admin session, article-search AC-10). If article-search stores preview rows, it must mark them separately.
- **Build order (open, owner: Pavlo, due before `/sdd:tasks cover-archive`)**: cover-archive needs `issue` and `issue_variant` (issue-create, built before the archive) as well as `article` and the publication marker (article-search). The agreed vertical order builds article-search **after** the archive. So when the archive is implemented, `article` and `published_at` will not exist yet. Options: (a) run article-search's `data-model` before the archive's `tasks`, and promote its `article` table and marker migration early; (b) have issue-create's data-model own `published_at` plus a minimal `article` table (variant, position, title, slug) that article-search later extends; (c) reorder article-search before the archive. This document does not decide.

## Breaking changes

None.
