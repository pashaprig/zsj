---
id: T3
title: "Add the question rule, passage cutting, result shaping and the Kyiv month to search/domain"
layer: "domain"
deps: []
blocks: ["T11", "T12"]
acs: ["AC-01", "AC-02", "AC-04", "AC-05"]
files_hint: ["src/modules/search/domain/", "src/modules/search/index.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T3 — Add the question rule, passage cutting, result shaping and the Kyiv month to search/domain

## Place in the sequence

- **Blocked by:** nothing — starts at once · **Blocks:** T11 — Store passages, count monthly searches and keep the per-address minute window, T12 — Search by meaning and build passages through the search module, recording the question nowhere · **Wave:** 1.
- **Lane:** shares files with T12 (`src/modules/search/index.ts`) — serialized with them, not parallel.

## Why (user story)

> **As a** Reader
> **I want** to type a question or a topic in my own words and get the newspaper's articles that are about it
> **So that** I find what the paper wrote on my problem without knowing the exact title or issue
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

> **As a** Reader searching on the Ukrainian version of the site
> **I want** to see matching Russian-variant articles, clearly marked as such, when no Ukrainian article matches
> **So that** I still get an answer the paper published, knowing it is in Russian
>
> — `spec.md §4, US-03, verbatim` · full text: [spec.md](../spec.md)

This task holds the pure rules of search by meaning — what a valid question is, how an article is cut into passages, and how scored passages become at most ten honest results.

## Inlined context

> **Passages (`search/domain`).** An article's text is cut along its paragraphs; paragraphs shorter than about two sentences are joined with the next, longer ones are cut at sentence ends, so each passage holds about 2–3 sentences; sub-headings travel with the following paragraph. Each passage is embedded as «title + passage» so a short passage keeps its article's subject.
>
> **Query (`search/application`).** The question is embedded once. The database returns the nearest passages of the search language by cosine distance; each article keeps only its best passage (its score and its Excerpt); articles below the similarity bar are dropped; at most 10 remain, closest first. On the Ukrainian version, when none remains, the same vector is searched again over Russian-variant passages — a second database read, no second paid call; on the Russian version there is no fallback.
>
> — `adr/0004`, Decision outcome, abridged · full text: [adr/0004](../adr/0004-search-paragraph-passages-by-vector-similarity-and-show-the-best-one-as-the-excerpt.md)

> ├── domain/            question rule (1–200 characters with some text); passage cutting; result shaping (best passage
> │                      per article, bar, ≤ 10, uk→ru fallback rule)
>
> — `sad.md §5`, `src/modules/search/` decomposition, verbatim · full text: [sad.md](../sad.md)

> `month` — The first day of a calendar month in Europe/Kyiv time, computed by the app (ADR-0005).
>
> — `data-model.md` §Entities, `search_month`, verbatim · full text: [data-model.md](../data-model.md)

```ts
type SearchOutcome =
  | { kind: 'invalid_question' } | { kind: 'too_many' } | { kind: 'unavailable' } | { kind: 'nothing' } | SearchFound;
type SearchFound = { kind: 'found'; language: Language; fallback: boolean; hits: SearchHit[] };   // hits 1 … 10
type SearchHit = { articleId: string; excerpt: string };   // the best passage
```
— `contracts/api-sync-report.md §C`, Search types, abridged · full text: [api-sync-report.md](../contracts/api-sync-report.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. Types `SearchOutcome`, `SearchFound`, `SearchHit` and the question rule are exported from the isomorphic `@/modules/search` (`src/modules/search/index.ts`).

## Acceptance criteria

### AC-01 — happy path

> **Given** the Ukrainian and the Russian variants of several Issues are published, and a Reader is on the Ukrainian version of the site
> **When** the Reader searches for «як знизити тиск без ліків»
> **Then** the Reader sees at most 10 results, closest first, each showing the article title, the Excerpt that best matches the question, the cover of the article's Language variant, the issue number and year; the results page also shows one Subscribe call
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

### AC-02 — error

> **Given** a Reader is on the search
> **When** the Reader submits an empty query, a query of only spaces or punctuation, or a query longer than 200 characters
> **Then** the site does not search and tells the Reader that the question must contain from 1 to 200 characters of text, keeping what they typed
>
> — `spec.md §5, AC-02, verbatim` · full text: [spec.md](../spec.md)

### AC-04 — happy path (nothing matches)

> **Given** no published article matches the question closely enough in the language of the site version the Reader searches on — and, on the Ukrainian version, none in the Russian variants either (AC-05)
> **When** a Reader searches for «ремонт автомобіля»
> **Then** the Reader sees «nothing found» with a link to the issue archive and the Subscribe call, and no loosely related articles are shown
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

### AC-05 — cross-context (language rule)

> **Given** a Reader searches on the Ukrainian version of the site, and no Ukrainian-variant article matches closely enough, but Russian-variant articles do
> **When** the search completes
> **Then** the Reader sees the matching Russian-variant articles under a notice that nothing was found in Ukrainian and these articles are in Russian; a Reader searching on the Russian version of the site only ever gets Russian-variant articles. The language of a search is the language of the site version the Reader searches on, whatever alphabet the question is typed in. Opening one of these Russian-variant articles takes the Reader to its one address on the Russian version of the site (AC-18), shown with the Russian site interface
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/modules/search/domain/question.ts` — `checkQuestion(raw)`: trim; valid when 1–200 characters (Unicode code points) and at least one letter or digit (`\p{L}|\p{N}`); else invalid.
- [ ] `src/modules/search/domain/passages.ts` — `cutPassages(title, blocks)` → `{ content, embedText }[]` per ADR-0004 (`embedText` = title + passage).
- [ ] `src/modules/search/domain/results.ts` — `shapeHits(rows: {articleId, content, similarity}[], bar)` → best passage per article, similarity ≥ bar, ≤ 10, closest first; `wantsFallback(language, hits)` true only for `uk` with no hit.
- [ ] `src/modules/search/domain/month.ts` — `kyivMonth(now: Date)` → `YYYY-MM-01` of the Europe/Kyiv calendar month.
- [ ] Types of `SearchOutcome` in `src/modules/search/index.ts`; unit tests beside each file.

## Edge cases

| Case | Behaviour |
|---|---|
| `""`, `"   "`, `"?!?!"` | invalid |
| 200 characters with letters / 201 characters | valid / invalid (the over-long text is not cut) |
| `"  тиск "` | valid, used as `тиск` |
| Several passages of one article in the rows | Only the best one is kept, as its Excerpt |
| Similarity exactly equal to the bar | Kept (≥) — breakdown decision |
| 25 articles over the bar | The 10 closest |
| `ru` page with no hit | No fallback — `nothing` |
| Last paragraph of an article shorter than two sentences | Joined with the previous passage (there is no next) — breakdown decision |
| `2026-11-30T23:30:00Z` | `2026-12-01` (already December in Kyiv) |

## Definition of Done

- [ ] Unit tests cover every Edge case row
- [ ] `src/modules/search/domain/` imports no `next/*`, Drizzle, `fs`
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
