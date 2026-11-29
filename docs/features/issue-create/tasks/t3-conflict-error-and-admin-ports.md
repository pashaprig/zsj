---
id: T3
title: "Add ConflictError with details to the shared errors and define the Admin ports of issues with in-memory fakes"
layer: "app"
deps: []
blocks: ["T4", "T5", "T6", "T7", "T8", "T9", "T10", "T11"]
acs: ["AC-04", "AC-06", "AC-10"]
files_hint: ["src/shared/errors/index.ts", "src/shared/errors/index.test.ts", "src/modules/issues/application/admin-ports.ts", "src/modules/issues/application/admin-fakes.test-helpers.ts", "src/modules/issues/application/admin-fakes.test.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"     # measured: 51 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T3 — Add ConflictError with details to the shared errors and define the Admin ports of issues with in-memory fakes

## Place in the sequence

- **Blocked by:** — · **Blocks:** T4 — Process Covers with sharp one at a time: header check by content, then…, T5 — Keep Cover copies as version-named files under COVERS_DIR with atomic…, T6 — Implement the Drizzle IssueStore writes with held-number and per-langu…, T7 — Implement the Drizzle IssueListReader: year headings, the open year's…, T8 — Add the createIssue use case: collect every field and picture error, p…, T9 — Add the addVariant and replaceCover use cases with the files-then-data…, T10 — Add the delete rule to issues/domain and the deleteVariant use case th…, T11 — Add the variant state to issues/domain and the listIssues use case pro… · **Wave:** 1 — no prerequisites, starts at once.
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** to enter an Issue's year and its number within the year and add one or both of its Language variants, each with its Cover
> **So that** I can then upload the articles of those variants
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task fixes the error shape every «already exists / cannot delete» answer uses and the ports every use case and repository is written against, so wave 2 can run in parallel.

## Inlined context

> Errors: `ValidationError` / `NotFoundError` / `UnauthorizedError` from `src/shared/errors`, plus a new `ConflictError` (409, code `conflict`) for «this Issue already exists», «this language already has a variant» and «a published variant cannot be deleted». «The variant no longer exists» (a delete or replacement from a stale tab, a publish of a deleted variant's preview — AC-10b) is a `NotFoundError`.
>
> — `sad.md §2, Conventions, Errors, verbatim` · full text: [sad.md](../sad.md)

> **F-1 (accepted, for `implement`):** `ErrorEnvelope` gains an optional `details` object, and `AppError` carries it; `toErrorResponse` copies it. This is additive: current callers and the admin-login envelope are unchanged.
>
> — `contracts/api-sync-report.md §B, finding F-1, verbatim` · full text: [api-sync-report.md](../contracts/api-sync-report.md)

> reason: { type: string, enum: [issue_exists, language_taken] }
> holder_key: On issue_exists — the Issue that holds the number (AC-04)
> variant_id: On language_taken — the existing variant, to offer replacing its Cover (AC-06)
>
> — `contracts/openapi.yaml, schemas ConflictError.details, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

> | { ok: false; code: 'conflict'; reason: 'variant_published' } // AC-10
>
> — `contracts/api-sync-report.md §C, DeleteVariantResult, abridged` · full text: [api-sync-report.md](../contracts/api-sync-report.md)

> ├── application/   archive reads (exist); createIssue, addVariant, replaceCover, deleteVariant, listIssues; ports: IssueStore, CoverProcessor, CoverStore, ArticleCounts, Clock
>
> — `sad.md §5, Internal decomposition, application line, verbatim` · full text: [sad.md](../sad.md)

**Contract-task rule:** these ports are new interfaces with no implementer yet, so this task compiles green on its own; T4–T7 implement them, T8–T11 use the fakes. Existing ports (`CoverFiles`, `IssuePageReader`, `ArchiveYearReader`) are not touched. — `tasks SKILL.md step 5, abridged` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

- Error envelope gains an optional `details` object (additive): `{ "error": { "code", "message", "details"? } }`; `code` enum adds `conflict` (409).

— `contracts/openapi.yaml, schemas Error + ConflictError, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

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

### AC-10 (US-05) — domain invariant (published variants stay)

> **Given** the Russian variant of Issue №11 of 2026 has published articles, or its articles are being published at this moment
> **When** the Admin tries to delete that variant or the whole Issue
> **Then** the site refuses, explains that a variant with published articles cannot be deleted because Readers' links to its articles must keep working, and nothing changes
>
> — `spec.md §5, AC-10, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `AppError` takes an optional `details`; `ConflictError(message, details)` → status 409, code `conflict`; `toErrorResponse` copies `details` when present; `ValidationError` also accepts `details` — `src/shared/errors/index.ts` (+ test)
- [ ] Define `IssueStore` (findHolder, createIssue, findIssue, addVariant, replaceCoverVersion, deleteVariant, withLockedVariant), `IssueListReader` (years, issuesOfYear, variantById, liveCovers), `CoverProcessor` (readHeader, process), `CoverStore` (write, read, removeVersion, removeVariant, sweep), `ArticleCounts`, `Clock` — `application/admin-ports.ts`
- [ ] In-memory fakes for every port, honouring held-number and per-language uniqueness and the published-variant refusal by throwing the same errors the infra will — `application/admin-fakes.test-helpers.ts`
- [ ] Unit tests of the fakes' refusals — `application/admin-fakes.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| `toErrorResponse(new ConflictError(...))` without details | 409, envelope without `details` key |
| existing `NotFoundError` / `ValidationError` callers | unchanged envelope (no `details`) |
| fake: create №7 while №7–8 is held | `ConflictError` `{ reason: 'issue_exists', holder_key: '2026-07-08' }` |
| fake: add `ru` where `ru` exists | `ConflictError` `{ reason: 'language_taken', variant_id }` |
| fake: delete a variant with `publishedAt` set | `ConflictError` `{ reason: 'variant_published' }` |

## Definition of Done

**Task DoD:** toErrorResponse maps ConflictError to 409 with code conflict and copies details, and unit tests show the in-memory IssueStore fake refuses a held number and a taken language like the database does.

- [ ] `src/shared/errors/index.test.ts` and `admin-fakes.test.ts` pass
- [ ] admin-login tests still green (envelope unchanged for them)
- [ ] lint + typecheck clean
