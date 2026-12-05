---
id: T13
title: "Add the render-publish-render freshness test and the 600-issue latency test"
layer: "tests"
deps: ["T11", "T12"]
blocks: []
acs: ["AC-10"]
files_hint: ["tests/archive.int.test.ts", "tests/helpers/seed-issues.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T13 — Add the render-publish-render freshness test and the 600-issue latency test

## Place in the sequence

- **Blocked by:** T11 — Issue page, T12 — Cover route · **Blocks:** — · **Wave:** 7, parallel with T14.
- **Lane:** shares `tests/helpers/seed-issues.ts` with T5 (done by then) — adds `seedArchiveScale`.

## Why (user story)

> **As an** Admin
> **I want** a variant to appear in the archive the moment I publish its articles, and its Cover to update when I replace it
> **So that** I never need a separate step to show an issue to Readers
>
> — `spec.md §4, US-07, verbatim` · full text: [spec.md](../spec.md)

This task pins the two whole-feature guarantees no unit test sees: no frozen pages, and the 500 ms budget.

## Inlined context

> Next.js renders an archive route statically […] freezing the archive so new publications never appear | High | […] an integration test renders, publishes another variant and renders again
>
> — `sad.md §11, risk 1, abridged` · full text: [sad.md](../sad.md)

> **QG-2.** archive year page p95 ≤ 500 ms with 600 Issues in the database; Issue page p95 ≤ 500 ms for a variant with 100 articles. **How verify:** integration test with 600 seeded Issues timing the archive-year and Issue-page reads
>
> — `sad.md §10, QG-2, abridged` · full text: [sad.md](../sad.md)

> `seedArchiveScale(db)` — 600 Issues across 2002–2026, Russian-only before 2022, both languages afterwards, one variant of 100 articles. It is used for the spec §6 / QG-2 latency check.
>
> — `data-model.md §Test fixtures, verbatim` · full text: [data-model.md](../data-model.md)

**Fallback:** read [sad.md](../sad.md) §10–§11. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-10 — cross-context (publishing and Cover changes reach the archive)

> *Checked at roadmap step 5 (article-search), which brings the publishing and replacing actions.*
>
> **Given** the Admin publishes the Ukrainian variant of Issue №12 of 2026 (article-search AC-14), later replaces its Cover (issue-create AC-08), and later replaces its articles with a corrected set (article-search AC-15)
> **When** a Reader browses the Ukrainian archive and opens that Issue page after each of these steps
> **Then** the variant's tile and Issue page appear at the same moment its articles become readable — never before, and never while the Admin only has a preview; within one minute of the Cover replacement the archive and the Issue page show the new Cover; after the articles are replaced the Issue page lists only the new set of articles in the paper's order
>
> — `spec.md §5, AC-10, verbatim` · full text: [spec.md](../spec.md)

Step 4 simulates «publish» and «replace articles» by writing rows directly; the real actions are checked at step 5.

## Checklist

- [ ] `tests/helpers/seed-issues.ts` — `seedArchiveScale(db)`.
- [ ] `tests/archive.int.test.ts` — read the year view and Issue page, set `published_at` on №12 / swap its article rows, read again: №12 appears, titles are the new set.
- [ ] same file — 600-issue seed; time 20 runs of `listArchiveYear` and `getIssuePage` (100 articles); assert p95 ≤ 500 ms.

## Edge cases

| Case | Behaviour |
|---|---|
| row written between two reads | second read shows it (no cache) |
| replaced article set | only the new titles, in `position` order |

## Definition of Done

- [ ] freshness test and latency test pass on PGlite
- [ ] lint + typecheck + test + build clean
