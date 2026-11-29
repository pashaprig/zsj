---
id: T11
title: "Add the variant state to issues/domain and the listIssues use case producing the IssueList view"
layer: "app"
deps: ["T3"]
blocks: ["T12"]
acs: ["AC-05", "AC-07"]
files_hint: ["src/modules/issues/domain/variant-state.ts", "src/modules/issues/domain/variant-state.test.ts", "src/modules/issues/application/list-issues.ts", "src/modules/issues/application/list-issues.test.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"     # measured: 44 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T11 — Add the variant state to issues/domain and the listIssues use case producing the IssueList view

## Place in the sequence

- **Blocked by:** T3 — Add ConflictError with details to the shared errors and define the Adm… · **Blocks:** T12 — Wire the Admin use cases and the publish lock helper into the issues p… · **Wave:** 2 — after its last prerequisite (T3).
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** a list of all Issues, newest first, with each one's Language variants with their Covers, and whether each variant has no articles yet or is published (and with how many articles)
> **So that** I can find the variant I need to work on and see what is still unfinished
>
> — `spec.md §4, US-03, verbatim` · full text: [spec.md](../spec.md)

This task computes everything the list screen shows; the page only renders it.

## Inlined context

> ```ts
> type IssueList = {
>   years: number[];                    // DISTINCT issue.year, newest first
>   openYear: number | null;            // the address's year if it has Issues, else the newest; null when there are none
>   issues: Array<{                     // the open year only, ordered by number_high DESC
>     key: string; label: string;       // «2026-07-08», «№7–8, 2026»
>     variants: Record<'uk' | 'ru',
>       | { state: 'none' }
>       | { state: 'no_articles'; variantId: string; coverVersion: string }
>       | { state: 'published'; variantId: string; coverVersion: string; articleCount: number }>;
>   }>;
> };
> ```
>
> — `contracts/api-sync-report.md §C, IssueList, verbatim` · full text: [api-sync-report.md](../contracts/api-sync-report.md)

> | Article count in the list | `ArticleCounts` port; article-search wires its implementation. Until then every variant shows «no articles yet» |
>
> — `sad.md §5, Contract table, Article count row, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. (Read by the server-rendered page `/admin/issues?year=<yyyy>`, T16.)

## Acceptance criteria

### AC-05 (US-02) — happy path (add the other variant; single-language Issues)

> **Given** Issue №11 of 2026 has only its Russian Language variant
> **When** the Admin adds its Ukrainian variant with a Cover that meets AC-03
> **Then** the list shows Issue №11 of 2026 with both variants; the Russian variant's state does not change, and the Ukrainian one is in the state «no articles yet», ready for its articles. An Issue with a single variant is a complete Issue — for example any issue before 2022, when the paper came out in Russian only: its variant is published and shown to Readers without waiting for the other language, the list shows the missing language neutrally as «no variant» (not as an error or unfinished work), and the public site never tells a Reader whether an Issue has, or lacks, a variant in the other language. The site does not restrict which languages an Issue of any year may have
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

### AC-07 (US-03) — happy path (list of Issues)

> **Given** the Admin is signed in and several Issues exist
> **When** the Admin opens the list of Issues
> **Then** the Issues are grouped by year, newest year first, with the newest year open and every other year closed until the Admin opens it (Covers of a closed year are not loaded); within a year they are ordered by number, newest first; a double issue sorts by its higher number (№7–8 sits where №8 would); each row shows «№11, 2026» and, for each language, one of: «no variant» with an action to add it; the Cover thumbnail with «no articles yet» and actions to upload articles, replace the Cover or delete the variant; or the Cover thumbnail with «published, 78 articles» and actions to replace the articles (article-search AC-15) or replace the Cover — never to delete it. An open preview of a variant's articles (article-search AC-10) does not change the variant's state in the list
>
> — `spec.md §5, AC-07, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `variantState(variant | undefined, articleCount)` → `{ state: 'none' } | { state: 'no_articles', … } | { state: 'published', …, articleCount }` — `domain/variant-state.ts` (+ test)
- [ ] `listIssues(deps, openYear?)` → `IssueList`: `reader.years()`, pick open year, `reader.issuesOfYear`, `articleCounts` for published variant ids, labels via `formatIssueLabel` / `formatIssueKey` — `application/list-issues.ts`
- [ ] Default `ArticleCounts` = returns 0 for every id (article-search wires the real one later)
- [ ] Unit tests with the T3 fakes

## Edge cases

| Case | Behaviour |
|---|---|
| no Issues | `{ years: [], openYear: null, issues: [] }` |
| `?year=2019` but 2019 has no Issues | newest year opened |
| Issue with only `ru` | `uk: { state: 'none' }` — neutral, not an error |
| double issue №7–8 | label «№7–8, 2026», key «2026-07-08», sorted at №8 |

## Definition of Done

**Task DoD:** Unit tests show listIssues returns years newest first, the requested year open when it has Issues (else the newest), rows by higher number newest first, and per language none, no_articles or published with its count.

- [ ] `variant-state.test.ts` and `list-issues.test.ts` pass
- [ ] lint + typecheck clean
