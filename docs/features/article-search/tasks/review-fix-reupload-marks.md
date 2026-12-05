---
id: T24
title: "Recompute the re-upload match marks and the removed list after every preview correction"
layer: "domain"
deps: ["T8", "T14"]
blocks: []
acs: ["AC-15"]
files_hint: ["src/modules/ingest/domain/corrections.ts", "src/modules/ingest/domain/matching.ts", "src/modules/ingest/application/correct-preview.ts", "tests/ingest-correct-preview.int.test.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T24 — Recompute the re-upload match marks and the removed list after every preview correction

Follow-up from [review-2026-12-05.md](../_review/review-2026-12-05.md) **F1** (stage-1, AC-15).

## Problem

`doc.removed` and the match marks were recomputed only by `matchToPublished` / `setMatch`. Excluding a matched article, or joining it
into the previous one, left its earlier article out of both `matched` and `removed`: SCR-09 did not list it, SCR-11 undercounted, yet
publishing deleted it. `edit_title` / `edit_text` left `addressChanged` / `textChanged` stale; an excluded article kept its match and
blocked `set_match` with `match_taken`.

## Acceptance criteria

### AC-15 — domain invariant (one set of articles per variant)

> **Given** the Russian variant of Issue №11 already has 78 published articles
> **When** the Admin uploads a new Word file for the same variant
> **Then** the site warns that publishing will replace those 78 articles, […] the preview marks every matched article whose text differs from the published one […]; if its title — and so its address — changed, its old address forever leads Readers to the new one; old articles with no match are removed (AC-07); […]
>
> — `spec.md §5, AC-15, abridged` · full text: [spec.md](../spec.md)

## Edge cases

| Case | Behaviour |
|---|---|
| Exclude a matched article | Its match is dropped; its earlier article appears in `removed` |
| Join a matched article into the previous one | Its earlier article appears in `removed`; the previous article's `textChanged` is recomputed |
| Split a matched article | The first part keeps the match, `textChanged` recomputed; the new part has no match |
| Edit title / text of a matched article | `addressChanged` / `textChanged` recomputed against the earlier article |
| Excluded article's earlier article set on another article | Allowed (no `match_taken`) |
| First upload (nothing published) | No change in behaviour |

## Definition of Done

- [ ] Domain unit tests cover every Edge case row; integration test: exclude a matched article → it is in `removed` and `checkPublish().removed` grows by 1
- [ ] `correctPreview` passes the published articles for every correction
- [ ] lint + typecheck + test + build green
