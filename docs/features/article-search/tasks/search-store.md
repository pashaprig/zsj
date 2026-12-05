---
id: T11
title: "Store passages, count monthly searches and keep the per-address minute window"
layer: "infra"
deps: ["T1", "T3"]
blocks: ["T12"]
acs: ["AC-03", "AC-03b"]
files_hint: ["src/modules/search/application/ports.ts", "src/modules/search/infra/passage-store.ts", "src/modules/search/infra/monthly-count.ts", "src/modules/search/infra/minute-window.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T11 — Store passages, count monthly searches and keep the per-address minute window

## Place in the sequence

- **Blocked by:** T1 — Promote the three staged migrations and declare the seven tables in the issues, search and ingest schemas, T3 — Add the question rule, passage cutting, result shaping and the Kyiv month to search/domain · **Blocks:** T12 — Search by meaning and build passages through the search module, recording the question nowhere · **Wave:** 2.
- **Lane:** own lane.

## Why (user story)

> **As a** Reader
> **I want** to type a question or a topic in my own words and get the newspaper's articles that are about it
> **So that** I find what the paper wrote on my problem without knowing the exact title or issue
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task stores what search compares and enforces the two limits that keep public search from overspending.

## Inlined context

> **Per-address window (`search/infra`).** A process-wide map keyed by `addressKey` (the address nginx sets — architecture map §Constraints) holding only the times of the last minute's searches; entries older than a minute are dropped on every write. Lost on a restart — accepted, it only resets a one-minute window.
> **Monthly count (`search/infra`).** One row per calendar month in Europe/Kyiv time; a single statement increments it only while it is below the configured limit and reports whether it did. No row incremented → «temporarily unavailable» (AC-03). The limit is a server configuration value (default 50 000). Publishing embeds through the same port but never touches the count.
>
> — `adr/0005`, Decision outcome, verbatim · full text: [adr/0005](../adr/0005-limit-searches-with-an-in-memory-minute-window-and-a-database-monthly-count.md)

> `INSERT INTO search_month (month, searches) VALUES ($m, 1) ON CONFLICT (month) DO UPDATE SET searches = search_month.searches + 1 WHERE search_month.searches < $limit RETURNING searches`. A returned row means the search was counted; no row means the limit is reached (AC-03).
> Nearest passages of one language by cosine distance […]. This is an **exact scan** (owner decision 2026-12-05): `WHERE language = $1`, and `embedding <=> $2` computed for every row of that language. […] No index serves it.
> Replacing a variant's passages: delete by the variant's article ids, then insert (Flow 2) → `passage_article_id_idx`.
>
> — `data-model.md` §Entities, `search_month` and `passage`, abridged · full text: [data-model.md](../data-model.md)

> `search` […] exposes a writer that replaces the passages of a variant's articles inside a given transaction.
>
> — `adr/0001`, Decision outcome, abridged

> **Hard rule:** Writers take the `tx` as a parameter and have no other way to write.
>
> — `sad.md §11`, abridged · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

| Table | Columns | Change |
|---|---|---|
| `passage` | `id`, `article_id`, `language`, `content`, `embedding` vector(512), `model` | written by the writer (delete + insert in `tx`), read by the nearest query |
| `search_month` | `month` date PK, `searches` | atomic increment-if-below-limit |

— `data-model.md` §Entities, abridged · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface. Ports in `src/modules/search/application/ports.ts`: `PassageIndex.nearest(language, vector, limit) → { articleId, content, similarity }[]` (best passage per article, `DISTINCT ON (article_id)`), `PassageWriter.replace(tx, articleIds, rows)`, `MonthlyCount.tryCount(month, limit) → boolean`, `MinuteWindow.allow(addressKey, now) → boolean`.

## Acceptance criteria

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

## Checklist

- [ ] `passage-store.ts` — `nearest` (similarity = `1 - (embedding <=> $v)`, best per article, closest 50 for the domain to shape) and `replace(tx, articleIds, rows)`; vectors as pgvector literals.
- [ ] `monthly-count.ts` — the single statement above.
- [ ] `minute-window.ts` — `Map<string, number[]>`, ≤ 20 in the last 60 s; drop old times on every write; drop empty keys so the map does not grow without bound.
- [ ] Integration tests use `createFakeEmbedder(512)` — the column is `vector(512)`, the helper's default is 8.

## Edge cases

| Case | Behaviour |
|---|---|
| 20th search in a minute from one address / 21st | allowed / refused |
| 21st from another address | allowed |
| Same address 61 s after its first search | allowed again |
| Count at `limit - 1`, two concurrent `tryCount` | Exactly one returns true |
| Count at the limit | false, row unchanged |
| First search of a new Kyiv month | New row with 1 |
| Article deleted | Its passages are gone from `nearest` |
| `uk` query | Never returns `ru` passages |

## Definition of Done

- [ ] Integration and unit tests cover every Edge case row
- [ ] No table or log line written here contains question text
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
