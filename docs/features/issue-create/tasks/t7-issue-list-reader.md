---
id: T7
title: "Implement the Drizzle IssueListReader: year headings, the open year's Issues with variants, a variant by id and the live Cover refs"
layer: "infra"
deps: ["T1", "T3"]
blocks: ["T12"]
acs: ["AC-07"]
files_hint: ["src/modules/issues/infra/issue-list-reader.ts", "src/modules/issues/infra/issue-list-reader.int.test.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "S"     # measured: 34 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T7 — Implement the Drizzle IssueListReader: year headings, the open year's Issues with variants, a variant by id and the live Cover refs

## Place in the sequence

- **Blocked by:** T1 — Declare the Issue tables in Drizzle, promote the staged create_issue m…, T3 — Add ConflictError with details to the shared errors and define the Adm… · **Blocks:** T12 — Wire the Admin use cases and the publish lock helper into the issues p… · **Wave:** 2 — after its last prerequisite (T1, T3).
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** a list of all Issues, newest first, with each one's Language variants with their Covers, and whether each variant has no articles yet or is published (and with how many articles)
> **So that** I can find the variant I need to work on and see what is still unfinished
>
> — `spec.md §4, US-03, verbatim` · full text: [spec.md](../spec.md)

This task gives the list of Issues its two cheap queries and the Admin Cover route and startup sweep their lookups.

## Inlined context

> - **List of Issues** (flow 5, AC-07): the year headings (`SELECT DISTINCT year … ORDER BY year DESC`), then every Issue of the open year ordered by `number_high DESC`, with its variants. → `issue_year_number_high_uq`
> - **List of Issues** (flow 5, AC-07): the variants of the open year's Issues (`WHERE issue_id IN (…)`), with `cover_version` for the Admin Cover thumbnail and `published_at` for the state. → `issue_variant_issue_language_uq`
> - **Admin Cover route** (flow 5): by variant id. → PK
> - **Startup sweep** (ADR-0002): reads all (`id`, `cover_version`) pairs to find Cover files no row refers to; a full scan of about 1 200 rows once per start. No index needed.
>
> — `data-model.md §Entities, access patterns (issue, issue_variant), abridged` · full text: [data-model.md](../data-model.md)

> | Latency p95 — create an Issue or add a variant with a Cover up to 10 MB, from sending to the Issue shown in the list | ≤ 5 s | timed in the integration environment on a 10 MB sample picture; server timing on the VPS at launch |
> | Latency p95 — list of Issues | ≤ 1 s from opening the list to the newest year shown with its Covers, with 600 Issues (every issue since 2002) | timed in the browser on the integration environment with 600 Issues; server timing on the VPS |
>
> — `spec.md §6, NFR table, two latency rows, verbatim` · full text: [spec.md](../spec.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

| Table | Column | Type | Constraints | Change |
|---|---|---|---|---|
| `issue` | `year`, `number_low`, `number_high`, `id` | smallint, uuid | `issue_year_number_high_uq` | read-only |
| `issue_variant` | `id`, `issue_id`, `language`, `cover_version`, `published_at` | uuid, text, timestamptz | PK, `issue_variant_issue_language_uq` | read-only |

— `data-model.md §Entities, list access patterns, abridged` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-07 (US-03) — happy path (list of Issues)

> **Given** the Admin is signed in and several Issues exist
> **When** the Admin opens the list of Issues
> **Then** the Issues are grouped by year, newest year first, with the newest year open and every other year closed until the Admin opens it (Covers of a closed year are not loaded); within a year they are ordered by number, newest first; a double issue sorts by its higher number (№7–8 sits where №8 would); each row shows «№11, 2026» and, for each language, one of: «no variant» with an action to add it; the Cover thumbnail with «no articles yet» and actions to upload articles, replace the Cover or delete the variant; or the Cover thumbnail with «published, 78 articles» and actions to replace the articles (article-search AC-15) or replace the Cover — never to delete it. An open preview of a variant's articles (article-search AC-10) does not change the variant's state in the list
>
> — `spec.md §5, AC-07, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `years()` → `number[]` newest first — `infra/issue-list-reader.ts`
- [ ] `issuesOfYear(year)` → rows `{ id, year, numberLow, numberHigh, variants: { id, language, coverVersion, publishedAt }[] }` ordered by `number_high DESC` — at most 2 queries
- [ ] `variantById(id)` → `{ id, issueId, language, coverVersion, publishedAt, key }` | null (non-UUID id → null)
- [ ] `liveCovers()` → `{ variantId, version }[]`
- [ ] Integration tests with `seedIssue` — `infra/issue-list-reader.int.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| no Issues at all | `years()` → `[]` |
| №7–8 and №9 in one year | order №9, №7–8 (sorted by `number_high`) |
| `variantById('not-a-uuid')` | `null`, no DB error |
| year with Issues but asked year has none | `issuesOfYear` → `[]` (use case picks the open year) |

## Definition of Done

**Task DoD:** Integration tests on createTestDb() show the year headings newest first, the open year's Issues ordered by number_high descending with their variants, variantById, and liveCovers listing every (variant id, cover_version).

- [ ] `issue-list-reader.int.test.ts` passes
- [ ] lint + typecheck clean
