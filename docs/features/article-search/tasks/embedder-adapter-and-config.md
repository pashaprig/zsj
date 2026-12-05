---
id: T4
title: "Add the OpenAI Embedder adapter and the feature's configuration values to env"
layer: "infra"
deps: []
blocks: ["T12", "T17"]
acs: ["AC-03"]
files_hint: ["src/shared/embeddings/openai.ts", "src/shared/embeddings/index.ts", "src/shared/env/index.ts", ".env.example"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T4 — Add the OpenAI Embedder adapter and the feature's configuration values to env

## Place in the sequence

- **Blocked by:** nothing — starts at once · **Blocks:** T12 — Search by meaning and build passages through the search module, recording the question nowhere, T17 — Add the search link to the header, the configurable Subscribe call, the phone-order offer and search on «page not found» · **Wave:** 1.
- **Lane:** own lane.

## Why (user story)

> **As a** Reader
> **I want** to type a question or a topic in my own words and get the newspaper's articles that are about it
> **So that** I find what the paper wrote on my problem without knowing the exact title or issue
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task gives search and publishing their first real embeddings provider and the server-configured limits, bar, subscription address and phone that later tasks read through `getEnv()`.

## Inlined context

> src/shared/embeddings/
> └── openai.ts          Embedder adapter: text-embedding-3-small at 512 dims, batching, timeout; never logs inputs
>
> — `sad.md §5`, decomposition, verbatim · full text: [sad.md](../sad.md)

> **Model.** OpenAI `text-embedding-3-small` with its output reduced to 512 dimensions; each passage row stores the model id (ADR-0003).
>
> — `adr/0004`, Decision outcome, abridged · full text: [adr/0004](../adr/0004-search-paragraph-passages-by-vector-similarity-and-show-the-best-one-as-the-excerpt.md)

> **Provider failure.** A provider error or a timeout gives «temporarily unavailable»; the count is not given back (simplest, at most one search per failure).
>
> — `adr/0005`, Decision outcome, verbatim · full text: [adr/0005](../adr/0005-limit-searches-with-an-in-memory-minute-window-and-a-database-monthly-count.md)

> **Configuration** (declared in `src/shared/env` and `.env.example`; changing one needs a restart, never a code change):
> - `EMBEDDINGS_API_KEY` (exists) — the provider key; […]
> - `SEARCH_MONTHLY_LIMIT` — Reader searches per calendar month, default 50 000 (spec §6).
> - `SEARCH_MIN_SIMILARITY` — the «close enough» bar, default set from the owner's 20 test questions (ADR-0004, spec §8).
> - `SUBSCRIPTION_URL` — optional; empty → the Subscribe call leads to the site's «Subscription» page (spec §8).
> - `ORDER_PHONE` — optional; the number the «order the whole issue by phone» offer shows; empty → the offer is not shown (spec §8).
>
> — `sad.md §7`, Configuration, abridged · full text: [sad.md](../sad.md)

> **Open question still open** (spec §8): «The "close enough" bar for search results is not known until it is tried on real articles. Default now: tuned on the owner's 20 test questions». Until the owner tunes it, `SEARCH_MIN_SIMILARITY` defaults to a provisional `0.35`, marked as such in `.env.example`.
>
> — `spec.md §8`, third open question, abridged · full text: [spec.md](../spec.md)

> **Hard rule:** read env only via `getEnv()` (`src/shared/env`); add every new var to the zod schema and `.env.example`. […] Use `createFakeEmbedder()` — tests never hit the network.
>
> — `CLAUDE.md` §Conventions, abridged · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Outbound only: `POST https://api.openai.com/v1/embeddings` with `{ model: "text-embedding-3-small", input: string[], dimensions: 512 }`, bearer `EMBEDDINGS_API_KEY`. No surface of the site's own.

## Acceptance criteria

### AC-03 — error (search unavailable)

> **Given** search is temporarily unavailable (the paid search service fails or the site's monthly search limit is reached, §6)
> **When** a Reader searches
> **Then** the Reader is told that search is temporarily unavailable and is offered the issue archive; every other page of the site keeps working
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/shared/embeddings/openai.ts` — `createOpenAiEmbedder({ apiKey, fetch = globalThis.fetch, batchSize = 100, timeoutMs })` implementing `Embedder` (`model`, `dimensions: 512`); splits inputs into batches, keeps order; `AbortSignal.timeout(timeoutMs)`; any non-2xx, network error, timeout or a vector of the wrong length → throws `EmbedderUnavailable` whose message names only the kind (status / timeout), never the input.
- [ ] Export `EmbedderUnavailable` from `src/shared/embeddings/index.ts`.
- [ ] `src/shared/env/index.ts` — add `SEARCH_MONTHLY_LIMIT` (positive integer, default 50000), `SEARCH_MIN_SIMILARITY` (0–1, default 0.35), `SUBSCRIPTION_URL` (optional URL, empty → undefined), `ORDER_PHONE` (optional string, empty → undefined).
- [ ] `.env.example` — the four values with one comment line each (the bar marked provisional, spec §8).
- [ ] Unit tests with an injected fake `fetch`; extend `src/shared/env/index.test.ts`.

## Edge cases

| Case | Behaviour |
|---|---|
| Empty input list | Returns `[]`, no request |
| 250 inputs | Three requests (100, 100, 50), vectors in input order |
| HTTP 429 / 500 / network error / timeout | `EmbedderUnavailable`; message has no input text |
| Provider returns 1536-long vectors | `EmbedderUnavailable` (wrong dimensions) |
| `SEARCH_MONTHLY_LIMIT=abc` | `parseEnv` throws naming the variable |
| `SUBSCRIPTION_URL=` (empty) | `undefined` |

## Definition of Done

- [ ] Adapter unit tests cover every Edge case row without network access
- [ ] env tests cover the defaults and the empty-to-undefined values
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
