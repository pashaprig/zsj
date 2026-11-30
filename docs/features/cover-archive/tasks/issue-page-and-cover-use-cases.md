---
id: T4
title: "Add getIssuePage and getPublicCover use cases over IssuePageReader and CoverFiles ports"
layer: "app"
deps: ["T1"]
blocks: ["T5", "T6"]
acs: ["AC-05", "AC-06", "AC-07"]
files_hint: ["src/modules/issues/application/issue-page.ts", "src/modules/issues/application/public-cover.ts", "src/modules/issues/application/issue-page.test.ts", "src/modules/issues/application/public-cover.test.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T4 — Add getIssuePage and getPublicCover use cases over IssuePageReader and CoverFiles ports

## Place in the sequence

- **Blocked by:** T1 — issue-key domain · **Blocks:** T5 — archive read repository, T6 — Cover file reader · **Wave:** 2 — unit-tested with fakes, no tables needed.
- **Lane:** own lane — its ports live in their own files, separate from T3.

## Why (user story)

> **As a** Reader
> **I want** to open an issue and see its Cover and the titles of all its articles in the order of the paper
> **So that** I know what the issue carries and can open any article
>
> — `spec.md §4, US-03, verbatim` · full text: [spec.md](../spec.md)

This task decides what an Issue page shows (or not-found) and whether a Cover picture may leave the server.

## Inlined context

> Issues->>Issues: parses the issue key strictly · alt key malformed, one half of a double issue, or not a year and number → not found · else reads the Published ru variant, its article titles in paper order, previous and next Published ru variants · alt no Published ru variant for this key → not found, same as for an Issue never created · else Issue page view: Cover, «№11, 2026», article count and titles, previous and next, Subscribe call
>
> — `sad.md §6, Flow 1, abridged` · full text: [sad.md](../sad.md)

> S->>S: parses the issue key and size strictly · alt malformed key or unknown size → not found · else checks that the ru variant of 2026-11 is Published and reads its Cover reference · alt not Published, or no such variant → not found, identical to an Issue that never existed · else reads the version of the Cover file (changes when the Admin replaces it) · alt the browser already holds this version → unchanged (not-modified) · else picture with its version tag, publicly cacheable for at most 60 s
>
> — `sad.md §6, Flow 5, abridged` · full text: [sad.md](../sad.md)

> **Chosen:** Option 1. A Next.js route handler […] asks the `issues` module whether that variant is Published, then streams the file with `Cache-Control: public, max-age=60` and an ETag, or answers 404.
>
> — `adr/0002-serve-public-covers-through-an-app-route-with-60-second-cache.md, Decision outcome, abridged` · full text: [ADR-0002](../adr/0002-serve-public-covers-through-an-app-route-with-60-second-cache.md)

> **Hard rule:** One read rule, applied to every page and every Cover picture of this feature: only Published variants of the page's language are ever shown, and an unpublished or missing variant gives the same «page not found» (AC-07, AC-08).
>
> — `spec.md §6.1, AuthZ/AuthN impact, verbatim` · full text: [spec.md](../spec.md)

**Fallback:** read [sad.md](../sad.md) §6 Flows 1 and 5, [ADR-0002](../adr/0002-serve-public-covers-through-an-app-route-with-60-second-cache.md). Do not guess.

## Data delta

No DB changes. (The ports are the read contract T5 / T6 implement.)

## API contract

Internal — no API surface. Ports:
- `IssuePageReader { findPublishedVariant(lang, key): { variantId } | null; articlesOf(variantId): { position, title, slug }[] /* paper order */; neighbours(lang, key): { previous: IssueKey | null; next: IssueKey | null } }`
- `CoverFiles { version(lang, key, size): string | null; read(lang, key, size): Uint8Array | null }`
- `IssuePageView { key, label, coverUrl, articleCount, articles: { title, href }[], previous, next, archiveYear }`; `getPublicCover` → `{ kind: 'not-modified', etag } | { kind: 'file', bytes, etag }`.

## Acceptance criteria

### AC-05 — happy path (Issue page)

> **Given** the Russian variant of Issue №11 of 2026 is published with 78 articles, and the Russian variants of №10 and №12 of 2026 are published
> **When** a Reader opens its tile in the archive
> **Then** the Reader sees the variant's full Cover, «№11, 2026», the number of articles and the titles of all 78 articles in the order they appear in the paper, each opening its article page (article-search AC-06); a link to the previous issue (№10, 2026) and the next issue (№12, 2026) of the same language, crossing year boundaries, with a link left out when there is no such published issue; a way back to the archive at 2026; and the Subscribe call
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

### AC-06 — error (an address that is not an Issue)

> **Given** Issue №11 of 2026 has a published Russian variant and the double issue №7–8 of 2026 has one too
> **When** a Reader opens a Russian Issue page address that does not match a published Russian variant — a number that was never created, a number without its two digits, only one number of a double issue («2026-07» or «2026-08», issue-create §1), or text that is not a year and number
> **Then** the Reader sees the «page not found» page that offers the archive and search, and is never taken to a different Issue
>
> — `spec.md §5, AC-06, verbatim` · full text: [spec.md](../spec.md)

### AC-07 — authorization (unpublished variants stay hidden)

> **Given** Issue №12 of 2026 has a Russian variant with its Cover, and none of its articles are published (issue-create AC-11)
> **When** a Reader browses the Russian archive for 2026, opens the address that would be its Issue page or its Cover picture, or follows the «next issue» link from №11
> **Then** the Reader sees nothing of it — no tile, no Cover, no year in the switcher that only it would fill, «page not found» for its addresses exactly as for an Issue that never existed, and the «next issue» link of №11 skips it; a Reader cannot tell an unpublished variant from a missing one
>
> — `spec.md §5, AC-07, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/modules/issues/application/issue-page.ts` — port + `getIssuePage(reader, lang, segment)`: `parseIssueKey` fails → `NotFoundError`; `findPublishedVariant` null → `NotFoundError`; article `href` = `/archive/<key>/<slug>`; `coverUrl` = `coverPath(lang, key, 'full')`; `archiveYear` = `key.year`.
- [ ] `src/modules/issues/application/public-cover.ts` — port + `getPublicCover(reader, files, lang, keyText, sizeText, ifNoneMatch?)`: bad language / key / size → `NotFoundError`; not Published → `NotFoundError`; `version` null → `NotFoundError`; `ifNoneMatch === etag` → not-modified; else bytes.
- [ ] `*.test.ts` beside each with in-memory fakes.

## Edge cases

| Case | Behaviour |
|---|---|
| «2026-07» when only №7–8 exists | `NotFoundError` — never the double issue |
| unpublished variant vs never-created key | the same `NotFoundError` (same message) |
| earliest / latest Published variant | `previous` / `next` is `null` |
| size «medium», language «en» | `NotFoundError` |
| Published variant whose Cover file is missing | `NotFoundError` |
| `If-None-Match` matches current version | not-modified, no bytes read |

## Definition of Done

- [ ] unit tests for AC-05 (order, count, neighbours, back year), AC-06 (every malformed form) and AC-07 (page + Cover identical not-found) pass against fakes
- [ ] no Drizzle / `next/*` / `fs` import in `application/`
- [ ] lint + typecheck + test + build clean
