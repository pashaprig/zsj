---
id: T6
title: "Implement the Drizzle IssueStore writes with held-number and per-language uniqueness and the variant row lock"
layer: "infra"
deps: ["T1", "T3"]
blocks: ["T12"]
acs: ["AC-04", "AC-06", "AC-09", "AC-10", "AC-10b"]
files_hint: ["src/modules/issues/infra/issue-store.ts", "src/modules/issues/infra/issue-store.int.test.ts"]
owner: "Pavlo"
estimate: "L"
context_budget: "M"     # measured: 66 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T6 — Implement the Drizzle IssueStore writes with held-number and per-language uniqueness and the variant row lock

## Place in the sequence

- **Blocked by:** T1 — Declare the Issue tables in Drizzle, promote the staged create_issue m…, T3 — Add ConflictError with details to the shared errors and define the Adm… · **Blocks:** T12 — Wire the Admin use cases and the publish lock helper into the issues p… · **Wave:** 2 — after its last prerequisite (T1, T3).
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** to delete a Language variant or a whole Issue, after confirming, as long as none of its articles are published
> **So that** I can fix a wrong year, number or language by recreating it before anything goes public
>
> — `spec.md §4, US-05, verbatim` · full text: [spec.md](../spec.md)

This task makes the database the final word on uniqueness and serializes delete against publish, so the catalogue stays correct under double sends and two tabs.

## Inlined context

> **Chosen:** Option 1. Whichever transaction locks the variant row second waits for the first and then sees its result: a delete after a publish sees the publication marker and refuses (AC-10); a publish after a delete finds no variant with that id and refuses (AC-10b) — a recreated Issue has new variant ids, so a stale preview can never land on it. «Being published at this moment» is the publish transaction being open. article-search must keep its preview keyed by the variant id and do its slow work (reading the Word file, embeddings) before the final transaction, which locks the row, checks it, writes the articles and the marker, and commits; `issues` exposes the lock-and-check helper through its `index.ts`.
>
> — `adr/0006, Decision outcome, abridged` · full text: [ADR-0006](../adr/0006-serialize-delete-and-publish-by-locking-the-variant-row.md)

> - **Create an Issue** (flow 1, AC-04): the cheap check «is any of these numbers already held this year» (`WHERE year = ? AND number IN (?, ?)`, joined to `issue` to name the holder, «held by Issue 2026-07-08») before the Cover is processed. Then the insert, where a unique violation on the PK means a double send or a resend won: answered as the same conflict.
> - **Delete the last variant** (flow 2, AC-09): the delete transaction first locks the Issue row (`SELECT … FROM issue WHERE id = $1 FOR UPDATE`), then the variant row; when no variant is left it deletes the Issue. Locking the Issue first keeps two tabs that delete the Issue's two variants at the same time from each seeing the other variant and leaving an Issue with none. It also makes a concurrent add-variant wait and then fail on its foreign key, which is answered «the Issue no longer exists» (flow 4).
> - **Add a variant** (flow 4, AC-05, AC-06): find the Issue's variants (`WHERE issue_id = ?`) to answer «this language already has a variant» before processing; then the insert, where a unique violation means a double send won (AC-06).
> - **Replace a Cover** (flow 3, AC-08): inside the lock, `UPDATE … SET cover_version = $2 WHERE id = $1`.
>
> — `data-model.md §Entities, access patterns of issue / issue_number / issue_variant, abridged` · full text: [data-model.md](../data-model.md)

> | `issue`, its held numbers, `issue_variant` | Created by this feature's migrations; `issue_variant.published_at` starts NULL and is written only by article-search's publish, never cleared |
> | Cover lookup (cover-archive) | The port's signature is unchanged: `CoverFiles.version` / `read` (language, issue key, size). Its adapter in `issues/infra` looks up the variant id and `cover_version` in the database, then reads `COVERS_DIR/<variant id>/<version>-<size>.webp`; `version()` returns `cover_version` (not the file's size and modification time), which becomes the ETag; the public address never changes on a replacement. Files are never overwritten in place (ADR-0002) |
> | Publish (article-search) | One transaction that first locks the variant row by its id (`issues` exposes the helper); no row → refuse «the variant no longer exists» (AC-10b); else write the articles and `published_at`; slow work happens before this transaction (ADR-0006) |
>
> — `sad.md §5, Contract with the neighbouring features, rows 1–3, verbatim` · full text: [sad.md](../sad.md)

> | The row-lock wait between delete and publish cannot be exercised on PGlite (one connection) | Medium | Both orderings tested on PGlite; one manual concurrent check against a real PostgreSQL database (a Neon branch) before launch | Pavlo |
>
> — `sad.md §11, PGlite lock row, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

| Table | Column | Type | Constraints | Change |
|---|---|---|---|---|
| `issue` | `id`, `year`, `number_low`, `number_high` | uuid, smallint ×3 | PK; UNIQUE (`year`, `number_high`) | written (insert), deleted; locked `FOR UPDATE` on last-variant delete |
| `issue_number` | `year`, `number`, `issue_id` | smallint, smallint, uuid | PK (`year`, `number`); FK CASCADE | written (insert); freed by cascade |
| `issue_variant` | `id`, `issue_id`, `language`, `cover_version`, `published_at` | uuid, uuid, text, uuid, timestamptz | PK; UNIQUE (`issue_id`, `language`); FK no action | written (insert, `cover_version` update, delete); `published_at` read only; locked `FOR UPDATE` by id |

— `data-model.md §Entities, issue / issue_number / issue_variant, write access, abridged` · full text: [data-model.md](../data-model.md)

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

### AC-09 (US-05) — happy path (delete an unpublished variant or Issue)

> **Given** Issue №12 of 2026 has only a Ukrainian variant, and none of its articles are published
> **When** the Admin deletes that variant and confirms the warning that the Issue is deleted together with its last variant
> **Then** the Issue and its Cover are gone, Issue №12 of 2026 can be created again, and an unfinished preview of that variant's articles is discarded; if the Admin cancels the confirmation, nothing changes. An unpublished variant can likewise be deleted while the Issue's other variant is published: after confirming, only that variant and its Cover are gone, and the Issue stays with its published variant unchanged (the whole Issue still cannot be deleted, AC-10)
>
> — `spec.md §5, AC-09, verbatim` · full text: [spec.md](../spec.md)

### AC-10 (US-05) — domain invariant (published variants stay)

> **Given** the Russian variant of Issue №11 of 2026 has published articles, or its articles are being published at this moment
> **When** the Admin tries to delete that variant or the whole Issue
> **Then** the site refuses, explains that a variant with published articles cannot be deleted because Readers' links to its articles must keep working, and nothing changes
>
> — `spec.md §5, AC-10, verbatim` · full text: [spec.md](../spec.md)

### AC-10b (US-05) — cross-context (a preview of a deleted variant)

> **Given** the Admin has a preview of a variant's articles open (article-search AC-10), and that variant is deleted meanwhile — for example from another browser tab
> **When** the Admin tries to publish that preview
> **Then** the site refuses and tells the Admin that the variant no longer exists; no article of that preview becomes public, even if an Issue with the same year and number has been created again since
>
> — `spec.md §5, AC-10b, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `findHolder(year, numbers)` → holder `IssueKey` | null — `infra/issue-store.ts`
- [ ] `createIssue({ issue, numbers, variants })` in one transaction; Postgres `23505` on `issue_number_year_number_pk` / `issue_year_number_high_uq` → re-read holder → `ConflictError('issue_exists', holder_key)`
- [ ] `findIssue(key)` (by `year` + `number_high`, then `number_low` compared) with its variants; `addVariant(issueId, row)`: `23505` → `ConflictError('language_taken', variant_id)`, `23503` (FK) → `NotFoundError`
- [ ] `replaceCoverVersion(variantId, version)` in a transaction locking the variant row → returns the old version; no row → `NotFoundError`
- [ ] `deleteVariant(variantId)`: lock Issue row, then variant row; `published_at` set → `ConflictError('variant_published')`; delete; when none left delete the Issue → `{ issueDeleted, coverVersion }`
- [ ] `withLockedVariant(variantId, tx => …)` — the publish helper for article-search (ADR-0006): no row → `NotFoundError`
- [ ] Integration tests incl. `Promise.all` double create and both delete/publish orderings — `infra/issue-store.int.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| same create sent twice via `Promise.all` | exactly one Issue; the other gets `issue_exists` with the holder key |
| №7 vs №7–8 in either order | `issue_exists` naming the existing Issue |
| add variant to an Issue deleted meanwhile | `NotFoundError` (FK violation mapped) |
| delete the same variant twice | second → `NotFoundError` |
| delete a variant of an Issue whose other variant is published | only that variant goes; Issue and published variant unchanged |
| publish (`withLockedVariant`) after delete + recreate of the same key | `NotFoundError` — new variant ids |
| raw DB error other than 23505/23503 | rethrown; never surfaced as text to the Admin |

## Definition of Done

**Task DoD:** Integration tests on createTestDb() show a double create yields one Issue and a 409 naming the holder, a second variant of one language is refused, a published variant cannot be deleted, deleting the last variant removes the Issue and frees its numbers, and withLockedVariant on a deleted id is NotFound.

- [ ] `issue-store.int.test.ts` passes on `createTestDb()`
- [ ] no raw DB error message reaches a thrown `AppError`
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
