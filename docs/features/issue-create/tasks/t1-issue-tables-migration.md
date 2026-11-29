---
id: T1
title: "Declare the Issue tables in Drizzle, promote the staged create_issue migration with its down, add the seed helpers"
layer: "migration"
deps: []
blocks: ["T6", "T7"]
acs: ["AC-04", "AC-06"]
files_hint: ["docs/features/issue-create/migrations/01_create_issue.up.sql", "docs/features/issue-create/migrations/01_create_issue.down.sql", "src/modules/issues/infra/schema.ts", "src/shared/db/schema.ts", "drizzle/", "tests/helpers/seed-issues.ts", "src/modules/issues/infra/schema.int.test.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"     # measured: 53 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T1 — Declare the Issue tables in Drizzle, promote the staged create_issue migration with its down, add the seed helpers

## Place in the sequence

- **Blocked by:** — · **Blocks:** T6 — Implement the Drizzle IssueStore writes with held-number and per-langu…, T7 — Implement the Drizzle IssueListReader: year headings, the open year's… · **Wave:** 1 — no prerequisites, starts at once.
- **Lane:** migration lane (serialized by `implement`); shares `tests/helpers/seed-issues.ts` with T20 — serialized.

## Why (user story)

> **As an** Admin
> **I want** to enter an Issue's year and its number within the year and add one or both of its Language variants, each with its Cover
> **So that** I can then upload the articles of those variants
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task creates the three tables whose keys make an Issue's identity and its one-variant-per-language rule impossible to duplicate.

## Inlined context

> issue-create adds **three tables** in one aggregate: `issue`, `issue_number` (the numbers an Issue holds) and `issue_variant`. It is the owner of the tables cover-archive reads, and it keeps cover-archive's proposed names and types: `issue (year, number_low, number_high)` and `issue_variant (issue_id, language, published_at)`.
> - Business rules live in `issues/domain/`: year 2002 to next year, numbers 1–24, a double issue is two consecutive numbers, language `uk` | `ru`. The tables therefore have no `CHECK`, trigger or DB `DEFAULT`, the same stance as `admin_session`. The database enforces only identity: primary keys, uniqueness and foreign keys.
> - Hard delete. A deleted Issue or variant is gone and its year and number can be created again (AC-09).
>
> — `data-model.md intro + Conventions followed, abridged` · full text: [data-model.md](../data-model.md)

> FK → `issue(id)` with no action on delete. The app deletes variants one by one through the delete rule, and the Issue only after its last variant. A cascade from `issue` would let a stray Issue delete remove a Published variant, which must never happen (AC-10); with no action the database refuses such a delete instead.
>
> — `data-model.md §Entities, issue_variant Constraints, abridged` · full text: [data-model.md](../data-model.md)

> **DB:** only `src/modules/*/infra/` touches Drizzle. Add a table in `src/modules/<m>/infra/schema.ts`, re-export it from `src/shared/db/schema.ts`, run `npm run db:generate`, then hand-write the pair `drizzle/down/<tag>.down.sql` (drizzle-kit is forward-only). Migrations run in CI/CD, never at app boot.
>
> — `CLAUDE.md §Conventions, DB, verbatim` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Downstream:** cover-archive T5 (`archive-read-repository`, status `blocked`) waits on these tables and lists `tests/helpers/seed-issues.ts` in its `files_hint`; put `seedIssue` / `seedIssueScale` there (data-model.md §Test fixtures names `tests/helpers/issues.ts` — the cover-archive path wins so both features share one helper). — `cover-archive tasks.json, T5 files_hint, abridged` · full text: [cover-archive tasks.json](../../cover-archive/tasks.json)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

| Table | Column | Type | Constraints | Change |
|---|---|---|---|---|
| `issue` | `id` | uuid | PK, app-generated (UUIDv7, `newId()`) | added |
| `issue` | `year` | smallint | NOT NULL | added |
| `issue` | `number_low` | smallint | NOT NULL | added |
| `issue` | `number_high` | smallint | NOT NULL; UNIQUE (`year`, `number_high`) `issue_year_number_high_uq` | added |
| `issue_number` | `year` | smallint | NOT NULL, PK (`year`, `number`) `issue_number_year_number_pk` | added |
| `issue_number` | `number` | smallint | NOT NULL, PK (with `year`) | added |
| `issue_number` | `issue_id` | uuid | NOT NULL, FK → `issue(id)` ON DELETE CASCADE; `issue_number_issue_id_idx` | added |
| `issue_variant` | `id` | uuid | PK, app-generated (UUIDv7) | added |
| `issue_variant` | `issue_id` | uuid | NOT NULL, FK → `issue(id)` (no action on delete); UNIQUE (`issue_id`, `language`) `issue_variant_issue_language_uq` | added |
| `issue_variant` | `language` | text | NOT NULL (`uk` \| `ru` checked in domain) | added |
| `issue_variant` | `cover_version` | uuid | NOT NULL — fresh `newId()` on every create and replacement | added |
| `issue_variant` | `published_at` | timestamptz | NULL; partial index `issue_variant_published_language_idx` (`language`, `issue_id`) WHERE `published_at IS NOT NULL` | added |

— `data-model.md §Entities + §Indexes, tables issue / issue_number / issue_variant, abridged` · full text: [data-model.md](../data-model.md)

Staged pair to promote: `docs/features/issue-create/migrations/01_create_issue.up.sql` / `01_create_issue.down.sql` → `drizzle/NNNN_create_issue.sql` (generated) + `drizzle/down/NNNN_create_issue.down.sql` (from the staged down). Expected `NNNN` = `0002` (after `0001_create_admin_session`).

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-04 (US-01) — domain invariant (one Issue per year and number)

> **Given** Issue №11 of 2026 already exists
> **When** the Admin creates Issue №11 of 2026 again — including by sending the same form twice in a row or resending it after a slow response
> **Then** exactly one Issue №11 of 2026 exists; the site tells the Admin that this Issue already exists and offers to open it, to add its missing variant or replace a Cover there; the Cover picture chosen in the rejected form is applied nowhere — the Admin chooses it again in the existing Issue. A double issue takes both its numbers: while №7–8 of 2026 exists, neither №7 nor №8 of 2026 can be created, and the other way round — the site names the existing Issue that already holds the number
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

### AC-06 (US-02) — domain invariant (one variant per language)

> **Given** Issue №11 of 2026 already has a Russian Language variant
> **When** the Admin tries to add another Russian variant to it
> **Then** the site blocks it, explains that an Issue has only one variant per language, and offers to replace that variant's Cover instead
>
> — `spec.md §5, AC-06, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Declare `issue`, `issueNumber`, `issueVariant` exactly as the Drizzle declaration in data-model.md — `src/modules/issues/infra/schema.ts`
- [ ] Re-export them from `src/shared/db/schema.ts`
- [ ] Run `npm run db:generate -- --name create_issue`; diff the generated `drizzle/0002_create_issue.sql` against the staged up file — same names and definitions (drizzle-kit omits IF NOT EXISTS and adds FKs as `ALTER TABLE`)
- [ ] Copy the staged down into `drizzle/down/0002_create_issue.down.sql`
- [ ] Add `seedIssue(db, { year, numbers, variants })` and `seedIssueScale(db)` (600 Issues 2002–2026, Russian-only before 2022, a few double issues) — `tests/helpers/seed-issues.ts`
- [ ] Integration test: up → down → up on `createTestDb()`; duplicate `(year, number)` rejected; second variant of one language rejected; deleting an `issue` that has a variant refused; deleting a variant-less `issue` cascades its `issue_number` rows — `src/modules/issues/infra/schema.int.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| №7 inserted while №7–8 holds (2026, 7) | PK `issue_number_year_number_pk` violation |
| №7–8 inserted while №7 holds (2026, 7) | same PK violation — both orders covered |
| `DELETE FROM issue` while a variant row exists | FK `issue_variant_issue_id_issue_id_fk` refuses (no cascade) |
| Down migration on a DB that has rows | tables dropped; Cover files stay on disk for the startup sweep |
| Generated SQL differs from the staged file | fix the schema declaration, not the staged SQL; re-run generate |

## Definition of Done

**Task DoD:** The promoted create_issue migration applies and reverts cleanly on createTestDb(), and an integration test shows the held-number PK and the per-language unique key reject duplicates.

- [ ] `npm run db:generate` output matches the staged up file (names, columns, indexes)
- [ ] staged migration is promoted to live `drizzle/`, then applies and reverts cleanly
- [ ] `schema.int.test.ts` passes (uniqueness + FK behaviour)
- [ ] `seedIssue` / `seedIssueScale` exported from `tests/helpers/seed-issues.ts`
