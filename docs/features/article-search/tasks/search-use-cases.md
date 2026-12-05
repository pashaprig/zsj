---
id: T12
title: "Search by meaning and build passages through the search module, recording the question nowhere"
layer: "app"
deps: ["T3", "T4", "T10", "T11"]
blocks: ["T15", "T18"]
acs: ["AC-01", "AC-02", "AC-03", "AC-03b", "AC-04", "AC-05"]
files_hint: ["src/modules/search/application/search-articles.ts", "src/modules/search/application/build-passages.ts", "src/modules/search/infra/compose.ts", "src/modules/search/server.ts", "src/modules/search/index.ts", "src/modules/auth/index.ts", "tests/helpers/seed-articles.ts", "tests/search-privacy.int.test.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T12 — Search by meaning and build passages through the search module, recording the question nowhere

## Place in the sequence

- **Blocked by:** T3 — Add the question rule, passage cutting, result shaping and the Kyiv month to search/domain, T4 — Add the OpenAI Embedder adapter and the feature's configuration values to env, T10 — Resolve article addresses and read the article page, its end lists and search cards, T11 — Store passages, count monthly searches and keep the per-address minute window · **Blocks:** T15 — Publish a variant all-or-nothing under the variant lock, with the publish check, T18 — Build the search page (SCR-01) with ArticleCard · **Wave:** 3.
- **Lane:** shares files with T3 (`src/modules/search/index.ts`), T10 (`tests/helpers/seed-articles.ts`) — serialized with them, not parallel.

## Why (user story)

> **As a** Reader
> **I want** to type a question or a topic in my own words and get the newspaper's articles that are about it
> **So that** I find what the paper wrote on my problem without knowing the exact title or issue
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

> **As a** Reader
> **I want** to be told plainly when the paper has nothing on my question, and where to look instead
> **So that** I don't waste time on articles that only look related
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

This task is search by meaning end to end inside the module — the use case the search page (T18) calls and the passage builder publishing (T15) calls.

## Inlined context

> - **Order of checks** for a submitted question: the question rule (1–200 characters with some text, AC-02) → the per-address window → the monthly count → the provider call. A refusal at any step makes no paid call.
> - **Provider failure.** A provider error or a timeout gives «temporarily unavailable»; the count is not given back.
> - **Nothing records the question.** No cache of questions or their vectors anywhere; […] the app never logs it — a log line names only the kind of event (limit hit, provider failure); […] the database receives the question's vector, never its text.
>
> — `adr/0005`, Decision outcome, abridged · full text: [adr/0005](../adr/0005-limit-searches-with-an-in-memory-minute-window-and-a-database-monthly-count.md)

> Query rule (all of US-01): the question is part of the results page's address, so a Reader can go back to or share their results; the question itself is never recorded anywhere — not in the site's data, not in a cache, not in the site's or the web server's logs (logs keep the page path without the question).
>
> — `spec.md §5`, query rule, verbatim · full text: [spec.md](../spec.md)

> Site-wide search spend | […] publishing variants does not count toward it and is never blocked by it
>
> — `spec.md §6`, NFR row, abridged

```ts
type SearchInput = { language: Language; question: string; addressKey: string };   // addressKey from auth (IPv4 / IPv6 /64)
// → SearchOutcome (T3)
```
— `contracts/api-sync-report.md §C`, abridged · full text: [api-sync-report.md](../contracts/api-sync-report.md)

> The marker question for QG-3 is a fixed string like «test-marker-question-7f3a». After a search, the test scans every text and jsonb column of every table for it.
>
> — `data-model.md` §Test fixtures, verbatim · full text: [data-model.md](../data-model.md)

> journald events without any question text: per-address limit hit, monthly limit reached, provider failure or timeout (search and publish) […]
>
> — `sad.md §7`, Monitoring, abridged · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes. Reads `passage`, writes `search_month` through T11's ports.

## API contract

Internal — no API surface. `@/modules/search/server`: `searchArticles(input: SearchInput): Promise<SearchOutcome>`, `buildPassages(articles: {articleId, language, title, body}[]) → PassageRow[]` (embeds in batches, outside any transaction), `writePassages(tx, articleIds, rows)`. `@/modules/auth`: export `addressKey` (already in `auth/domain/address-key.ts`).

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

### AC-03 — error (search unavailable)

> **Given** search is temporarily unavailable (the paid search service fails or the site's monthly search limit is reached, §6)
> **When** a Reader searches
> **Then** the Reader is told that search is temporarily unavailable and is offered the issue archive; every other page of the site keeps working
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

### AC-03b — error (too many searches)

> **Given** a Reader has made 20 searches within the last minute from the same address (one IPv4 address or one IPv6 home-network block, as in admin-login AC-07)
> **When** the Reader searches again
> **Then** the site does not search and asks the Reader to try again in a minute, while other Readers' searches keep working; the site keeps no record of the Reader's queries
>
> — `spec.md §5, AC-03b, verbatim` · full text: [spec.md](../spec.md)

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

- [ ] `search-articles.ts` — `checkQuestion` → `MinuteWindow.allow` → `MonthlyCount.tryCount(kyivMonth(now), SEARCH_MONTHLY_LIMIT)` → `Embedder.embed([q])` (failure → `unavailable`) → `nearest(language)` → `shapeHits(bar)` → if `wantsFallback`, `nearest('ru')` with the same vector → outcome. Log events by kind only.
- [ ] `build-passages.ts` — `cutPassages` per article, `embed(embedText[])` in batches, rows with `model`; never touches `MonthlyCount`.
- [ ] `infra/compose.ts` + `server.ts` — wire T11 adapters, `createOpenAiEmbedder` (T4) with a short search timeout, `getEnv()` limit and bar; tests inject `createFakeEmbedder(512)`.
- [ ] Export `addressKey` from `src/modules/auth/index.ts`.
- [ ] Extend `tests/helpers/seed-articles.ts` to embed and insert passages.
- [ ] `tests/search-privacy.int.test.ts` — search the marker, scan every text/jsonb column of every table and the captured log calls.

## Edge cases

| Case | Behaviour |
|---|---|
| Invalid question | `invalid_question`; window, count and provider untouched |
| 21st search in a minute | `too_many`; count and provider untouched |
| Monthly limit reached | `unavailable`; provider untouched |
| Provider throws / times out | `unavailable`; the count stays incremented |
| uk page, uk hits under the bar, ru hits over it | `found`, `fallback: true`, `language: 'ru'`, one embed call |
| ru page, nothing over the bar | `nothing` (no uk fallback) |
| uk page, nothing in uk or ru | `nothing` |
| Publishing builds 1 200 passages | `search_month` unchanged |

## Definition of Done

- [ ] Unit tests (fakes) cover the first four Edge case rows with a spy on the provider
- [ ] Integration tests cover the rest plus the bar and the 10 cap
- [ ] Privacy test: the marker question is found nowhere
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
