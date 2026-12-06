---
id: T12
title: "Serve public Covers through /covers/[lang]/[key]/[size] with a 60 s cache and ETag"
layer: "ports"
deps: ["T7"]
blocks: ["T13"]
acs: ["AC-07", "AC-10", "AC-11"]
files_hint: ["src/app/covers/[lang]/[key]/[size]/route.ts", "src/app/covers/[lang]/[key]/[size]/route.int.test.ts", "src/proxy.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T12 — Serve public Covers through /covers/[lang]/[key]/[size] with a 60 s cache and ETag

## Place in the sequence

- **Blocked by:** T7 — wire issues public API · **Blocks:** T13 — freshness and latency tests · **Wave:** 5, parallel with T10.
- **Lane:** own lane (only task touching `src/proxy.ts`).

## Why (user story)

> **As an** Admin
> **I want** a variant to appear in the archive the moment I publish its articles, and its Cover to update when I replace it
> **So that** I never need a separate step to show an issue to Readers
>
> — `spec.md §4, US-07, verbatim` · full text: [spec.md](../spec.md)

This task is the only door Cover pictures leave through, checked against the publication rule.

## Inlined context

> **Chosen:** Option 1. A Next.js route handler outside the locale prefix (e.g. `/covers/<language>/<issue key>/<size>`, excluded from the locale middleware matcher in `src/proxy.ts`) asks the `issues` module whether that variant is Published, then streams the file with `Cache-Control: public, max-age=60` and an ETag, or answers 404.
>
> — `adr/0002-serve-public-covers-through-an-app-route-with-60-second-cache.md, Decision outcome, verbatim` · full text: [ADR-0002](../adr/0002-serve-public-covers-through-an-app-route-with-60-second-cache.md)

> alt malformed key or unknown size → not-found answer, same as for a missing Issue · alt not Published, or no such variant → not-found answer, identical to an Issue that never existed · alt the browser already holds this version → not-modified answer, the cached picture is kept for another 60 s · else picture, publicly cacheable for at most 60 s
>
> — `sad.md §6, Flow 5, abridged` · full text: [sad.md](../sad.md)

> The Cover route answers 404 via `toErrorResponse`
>
> — `sad.md §8, Error handling, abridged` · full text: [sad.md](../sad.md)

> **How verify:** integration test — after a replacement the Cover route returns the new bytes with `max-age` ≤ 60 and a new ETag
>
> — `sad.md §10, QG-4, verbatim` · full text: [sad.md](../sad.md)

> **Hard rule:** Every archive route and the Cover route opt out of static rendering explicitly (ADR-0001).
>
> — `sad.md §11, risk 1, abridged` · full text: [sad.md](../sad.md)

**Fallback:** read [ADR-0002](../adr/0002-serve-public-covers-through-an-app-route-with-60-second-cache.md) and [sad.md](../sad.md) §6 Flow 5. Do not guess.

## Data delta

No DB changes.

## API contract

- `GET /covers/{lang}/{issueKey}/{size}` (`lang` ∈ `uk|ru`, `size` ∈ `full|thumb`) → `200` image bytes, `Cache-Control: public, max-age=60`, `ETag` · `304` when `If-None-Match` matches · `404` `{ "error": { "code": "not_found", … } }` for every not-found case.

— `adr/0002, Decision outcome + sad.md §6 Flow 5, abridged` · no OpenAPI file (`target_surfaces: [web-frontend]`).

## Acceptance criteria

### AC-07 — authorization (unpublished variants stay hidden)

> **Given** Issue №12 of 2026 has a Russian variant with its Cover, and none of its articles are published (issue-create AC-11)
> **When** a Reader browses the Russian archive for 2026, opens the address that would be its Issue page or its Cover picture, or follows the «next issue» link from №11
> **Then** the Reader sees nothing of it — no tile, no Cover, no year in the switcher that only it would fill, «page not found» for its addresses exactly as for an Issue that never existed, and the «next issue» link of №11 skips it; a Reader cannot tell an unpublished variant from a missing one
>
> — `spec.md §5, AC-07, verbatim` · full text: [spec.md](../spec.md)

### AC-10 — cross-context (publishing and Cover changes reach the archive)

> *Checked at roadmap step 5 (article-search), which brings the publishing and replacing actions.*
>
> **Given** the Admin publishes the Ukrainian variant of Issue №12 of 2026 (article-search AC-14), later replaces its Cover (issue-create AC-08), and later replaces its articles with a corrected set (article-search AC-15)
> **When** a Reader browses the Ukrainian archive and opens that Issue page after each of these steps
> **Then** the variant's tile and Issue page appear at the same moment its articles become readable — never before, and never while the Admin only has a preview; within one minute of the Cover replacement the archive and the Issue page show the new Cover; after the articles are replaced the Issue page lists only the new set of articles in the paper's order
>
> — `spec.md §5, AC-10, verbatim` · full text: [spec.md](../spec.md)

### AC-11 — happy path (addresses and sharing)

> **Given** the Russian variant of Issue №11 of 2026 is published
> **When** a Reader copies its Issue page address, shares it, or a search engine visits the archive
> **Then** the Issue page has exactly one address on the Russian version of the site, built from the year and the two-digit number(s) — «2026-11», «2026-03», «2026-07-08» for a double issue, never an internal number — which opens the same page for anyone; a shared link previews with the variant's Cover, the paper's name and «№11, 2026» in the language of the variant; the archive year pages and Issue pages are open to search engines, and each archive year page names its counterpart year page in the other language for search engines when that year has a published variant there
>
> — `spec.md §5, AC-11, verbatim` · full text: [spec.md](../spec.md)

This task owns the Cover-replacement clause of AC-10 (simulated by overwriting the file) and the preview-image fetch of AC-11.

## Checklist

- [ ] `src/app/covers/[lang]/[key]/[size]/route.ts` — `dynamic = 'force-dynamic'`; `getPublicCover(...)` with `If-None-Match`; 200 / 304 / 404 per contract; errors through `toErrorResponse`.
- [ ] `src/proxy.ts` — add `covers` to the excluded prefixes of the matcher.
- [ ] `route.int.test.ts` — seeded DB + temp `COVERS_DIR`.

## Edge cases

| Case | Behaviour |
|---|---|
| unpublished vs never-created key | identical status and body (404) |
| `/covers/en/2026-11/thumb`, `/covers/ru/2026-11/huge` | 404 |
| file overwritten in place | new `ETag`, new bytes; old `If-None-Match` → 200 |
| matching `If-None-Match` | 304, no body |
| `/covers/...` request | not routed into `[locale]` (no `/uk/covers` redirect) |

## Definition of Done

- [ ] integration test: Published → 200 with `max-age=60` + ETag; unpublished and missing → identical 404; overwrite → new ETag; matching ETag → 304
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build clean
