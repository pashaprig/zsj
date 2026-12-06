---
id: T11
title: "Build the Issue page (SCR-02) with previous/next, Subscribe call and preview metadata"
layer: "ui"
deps: ["T10"]
blocks: ["T13", "T14"]
acs: ["AC-05", "AC-06", "AC-07", "AC-08", "AC-11"]
files_hint: ["src/app/[locale]/archive/[key]/page.tsx", "src/components/issue-page-view.tsx", "messages/uk.json", "messages/ru.json"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T11 — Build the Issue page (SCR-02) with previous/next, Subscribe call and preview metadata

## Place in the sequence

- **Blocked by:** T10 — archive year pages (creates `[key]/page.tsx`; brings T7 + T8) · **Blocks:** T13 — freshness and latency tests, T14 — phone-width e2e · **Wave:** 6.
- **Lane:** shares `src/app/[locale]/archive/[key]/page.tsx` with T10 and `messages/*.json` with T8–T10 — serialized.

## Why (user story)

> **As a** Reader
> **I want** to move from one issue to the previous or next one, and to find the Subscribe call on the archive and issue pages
> **So that** I keep exploring the paper and can subscribe to the print edition when I want more
>
> — `spec.md §4, US-04, verbatim` · full text: [spec.md](../spec.md)

This task puts SCR-02 on screen (US-03 is its other half) and makes it shareable.

## Inlined context

> | default | […] «← Archive 2026» back link (to the archive at the issue's year); heading «№11, 2026»; full Cover; the number of articles (plural forms per locale); an ordered list of all article titles in the paper's order, each a link to its article page (SCR-04); «← №10, 2026» and «№12, 2026 →» links to the nearest Published variants of this language, crossing year boundaries; one SubscribeCall | `SiteHeader`, `Button` (`variant="link"`, `asChild`) + `Link` for «back», `Button` (`variant="outline"`, `asChild`) + `Link` for previous / next, `Link` per title in an `<ol>`, `SubscribeCall` |
> | no-previous / no-next | […] The missing link is simply absent — no disabled button, no placeholder |
> | error | […] `NotFoundError` → `notFound()` → **SCR-03**, identical for every case; never a different Issue |
>
> — `screens.md §SCR-02, states, abridged` · full text: [screens.md](../screens.md)

> - **Article links before step 5:** article pages arrive with article-search (roadmap step 5), so at step 4 a title leads to a «page not found». Expected.
> - **Non-visual (AC-08, AC-11):** metadata title carries the paper's name and «№11, 2026» in the variant's language; the Open Graph image is the absolute full Cover address; the page is indexable and declares **no** other-language counterpart.
> - ≥ 768 px: the Cover in a left column (~1/3 width); the rest in the right column.
>
> — `screens.md §SCR-02, Notes + wireframe, abridged` · full text: [screens.md](../screens.md)

> | Images | Plain `<img>` with width and height, no Next.js image optimizer […] |
>
> — `sad.md §8, Images, abridged` · full text: [sad.md](../sad.md)

> **Hard rule:** Every archive route and the Cover route opt out of static rendering explicitly (ADR-0001).
>
> — `sad.md §11, risk 1, abridged` · full text: [sad.md](../sad.md)

**Fallback:** read [screens.md](../screens.md) SCR-02 and [sad.md](../sad.md) §6 Flows 1 and 6. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. Page `GET /archive/{issueKey}` (Russian under `/ru`); calls `getIssuePage` from `@/modules/issues`.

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

### AC-08 — domain invariant (one language per page)

> **Given** Issue №11 of 2026 has a published Russian variant and no published Ukrainian one, and Issue №3 of 2021 has only a Russian variant (the paper came out in Russian only before 2022)
> **When** a Reader browses the Ukrainian archive or opens any Issue page
> **Then** the Ukrainian archive shows neither №11 of 2026 nor any year before 2022 that has no Ukrainian variant, every tile, article title and previous/next link on a page belongs to the same language as that page, and no archive or Issue page tells the Reader whether an Issue has, or lacks, a variant in the other language (issue-create AC-05)
>
> — `spec.md §5, AC-08, verbatim` · full text: [spec.md](../spec.md)

### AC-11 — happy path (addresses and sharing)

> **Given** the Russian variant of Issue №11 of 2026 is published
> **When** a Reader copies its Issue page address, shares it, or a search engine visits the archive
> **Then** the Issue page has exactly one address on the Russian version of the site, built from the year and the two-digit number(s) — «2026-11», «2026-03», «2026-07-08» for a double issue, never an internal number — which opens the same page for anyone; a shared link previews with the variant's Cover, the paper's name and «№11, 2026» in the language of the variant; the archive year pages and Issue pages are open to search engines, and each archive year page names its counterpart year page in the other language for search engines when that year has a published variant there
>
> — `spec.md §5, AC-11, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/components/issue-page-view.tsx` — back link, h1, full Cover `<img>` (eager, width/height), ICU-plural article count, `<ol>` of `Link`s, previous/next (absent when `null`), `SubscribeCall`; two columns at ≥768 px.
- [ ] `src/app/[locale]/archive/[key]/page.tsx` — Issue branch of `parseArchiveSegment` → `getIssuePage`; `NotFoundError` → `notFound()`.
- [ ] `generateMetadata` Issue branch: title «Здоровий спосіб життя — №11, 2026» in the locale, `openGraph.images` = `SITE_URL` + full Cover path, no `alternates.languages`.
- [ ] `messages/*.json` — `Issue.back`, `Issue.articles` (ICU plural), `Issue.previous`, `Issue.next`.
- [ ] integration tests on seeded `createTestDb()` per AC.

## Edge cases

| Case | Behaviour |
|---|---|
| `/ru/archive/2026-07` when only №7–8 exists | 404 SCR-03 |
| ru №12 unpublished | `/ru/archive/2026-12` body equals the never-created 404; №11 «next» skips it |
| earliest Published variant | no previous link, nothing in its place |
| №1 of 2026, previous is №24 of 2025 | «← №24, 2025» |
| uk page of an Issue with ru variant only | 404; nothing hints at ru |
| title containing `<b>` | shown as text |

## Definition of Done

- [ ] tests for AC-05, AC-06, AC-07 (identical 404), AC-08 and the AC-11 metadata (OG image absolute, no alternates) pass
- [ ] `next build` marks the route dynamic (`ƒ`)
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build clean
