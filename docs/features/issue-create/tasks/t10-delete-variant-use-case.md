---
id: T10
title: "Add the delete rule to issues/domain and the deleteVariant use case that removes the Cover files after commit"
layer: "app"
deps: ["T3"]
blocks: ["T12"]
acs: ["AC-09", "AC-10"]
files_hint: ["src/modules/issues/domain/delete-rule.ts", "src/modules/issues/domain/delete-rule.test.ts", "src/modules/issues/application/delete-variant.ts", "src/modules/issues/application/delete-variant.test.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"     # measured: 49 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T10 — Add the delete rule to issues/domain and the deleteVariant use case that removes the Cover files after commit

## Place in the sequence

- **Blocked by:** T3 — Add ConflictError with details to the shared errors and define the Adm… · **Blocks:** T12 — Wire the Admin use cases and the publish lock helper into the issues p… · **Wave:** 2 — after its last prerequisite (T3).
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** to delete a Language variant or a whole Issue, after confirming, as long as none of its articles are published
> **So that** I can fix a wrong year, number or language by recreating it before anything goes public
>
> — `spec.md §4, US-05, verbatim` · full text: [spec.md](../spec.md)

This task lets the Admin undo a mistaken unpublished variant or Issue while making a published one impossible to delete.

## Inlined context

> Issues->>DB: begins, locks the variant row by id
> alt the variant is published
>     Issues->>DB: rolls back
>     Issues-->>UI: conflict, a published variant cannot be deleted
> else the variant is already gone, e.g. deleted in another tab
>     Issues-->>UI: not found
> else unpublished
>     Issues->>DB: deletes the variant, and the Issue with its held numbers when it was the last variant, commits
>     Issues->>Disk: removes the variant's Cover copies
>
> — `sad.md §6, Critical flow 2, abridged` · full text: [sad.md](../sad.md)

> ```ts
> type DeleteVariantResult =
>   | { ok: true; issueDeleted: boolean }                   // issueDeleted: it was the last variant (AC-09)
>   | { ok: false; code: 'conflict'; reason: 'variant_published' } // AC-10
>   | { ok: false; code: 'not_found' }                       // already gone, e.g. another tab
>   | SessionEnded;                                          // AC-12
> ```
>
> — `contracts/api-sync-report.md §C, DeleteVariantResult, verbatim` · full text: [api-sync-report.md](../contracts/api-sync-report.md)

> ├── domain/ … delete rule (only with no published articles, the last variant takes the Issue)
>
> — `sad.md §5, Internal decomposition, domain line, abridged` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. (The server action wrapping this use case is T19; its result type is `DeleteVariantResult` above.)

## Acceptance criteria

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

## Checklist

- [ ] `canDelete({ publishedAt })` and `deletesIssue(remainingVariants)` — `domain/delete-rule.ts` (+ test)
- [ ] `deleteVariant(deps, variantId)` → `{ issueDeleted }`: `store.deleteVariant` (lock + rule inside), then `coverStore.removeVariant(variantId)`; a failed file removal is logged, not thrown (sweep cleans up) — `application/delete-variant.ts`
- [ ] Unit tests with the T3 fakes

## Edge cases

| Case | Behaviour |
|---|---|
| variant published or being published (lock held) | `ConflictError('variant_published')`, nothing removed |
| variant already deleted in another tab | `NotFoundError` |
| file removal fails after commit | delete still succeeds; orphan left for the startup sweep |
| one of two variants, other published | only this variant goes, `issueDeleted: false` |

## Definition of Done

**Task DoD:** Unit tests show deleteVariant returns issueDeleted true for the last variant, refuses a published variant with variant_published, answers a missing variant with not_found, and removes the Cover directory only after the store commits.

- [ ] `delete-rule.test.ts` and `delete-variant.test.ts` pass
- [ ] lint + typecheck clean
