---
id: T14
title: "Add Playwright and the 360 px e2e check for the archive year page and the Issue page"
layer: "tests"
deps: ["T11"]
blocks: []
acs: ["AC-01", "AC-05"]
files_hint: ["playwright.config.ts", "e2e/archive.spec.ts", "package.json"]
owner: "Pavlo"
estimate: "M"
context_budget: "S"
status: "blocked"
step: "dropped — owner: no e2e, checks the 360 px layout by hand"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T14 — Add Playwright and the 360 px e2e check for the archive year page and the Issue page

## Place in the sequence

- **Blocked by:** T11 — Issue page · **Blocks:** — · **Wave:** 7, parallel with T13.
- **Lane:** own lane (first e2e in the repo; touches `package.json`).

## Why (user story)

> **As a** Reader
> **I want** to see the Covers of the published issues in the language of the site version I use, newest first
> **So that** I recognise the issues I know and pick one to look into
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task proves the pages work on a phone, which no PGlite test can see.

## Inlined context

> | Phone width | every archive and Issue page usable at 360 px wide with no sideways scrolling; at least 2 tiles per row | e2e check at 360 px |
> | Page weight — archive year page | ≤ 1.6 MB transferred for a year of 24 issues, Covers included […]; tiles below the first screen load only when scrolled to |
>
> — `spec.md §6, Phone width + Page weight rows, abridged` · full text: [spec.md](../spec.md)

> Tests: Vitest; integration tests against PGlite […]; Playwright E2E arrives with the first real pages
>
> — `docs/architecture-map.md §Stack, Tests, abridged` · full text: [architecture-map.md](../../../architecture-map.md)

**Fallback:** read [spec.md](../spec.md) §6 and [screens.md](../screens.md) SCR-01 / SCR-02. Do not guess.

## Data delta

No DB changes. (The e2e run needs a seeded PostgreSQL behind `DATABASE_URL` — a throwaway local or Neon branch DB, seeded with `seedIssue`; never production.)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-01 — happy path

> **Given** the Russian variants of Issues №9, №10 and the double issue №7–8 of 2026 are published, and a Reader is on the Russian version of the site
> **When** the Reader opens the archive
> **Then** the Reader sees the newest year that has a published Russian variant (2026) and its tiles, newest first — №10, №9, №7–8 (a double issue sorts by its higher number) — each showing the variant's Cover thumbnail and its number and year («№7–8, 2026»); every tile opens that variant's Issue page; the page also shows one Subscribe call
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

### AC-05 — happy path (Issue page)

> **Given** the Russian variant of Issue №11 of 2026 is published with 78 articles, and the Russian variants of №10 and №12 of 2026 are published
> **When** a Reader opens its tile in the archive
> **Then** the Reader sees the variant's full Cover, «№11, 2026», the number of articles and the titles of all 78 articles in the order they appear in the paper, each opening its article page (article-search AC-06); a link to the previous issue (№10, 2026) and the next issue (№12, 2026) of the same language, crossing year boundaries, with a link left out when there is no such published issue; a way back to the archive at 2026; and the Subscribe call
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `npm i -D @playwright/test`; `package.json` script `e2e`; `playwright.config.ts` (viewport 360×740, `webServer` = `npm run dev`).
- [ ] `e2e/archive.spec.ts` — `/ru/archive`: tile order, ≥2 tiles in the first row, `scrollWidth ≤ clientWidth`; click a tile → Issue page shows «№11, 2026», count, previous/next; same width check.
- [ ] Keep `e2e/` out of Vitest's include.

## Edge cases

| Case | Behaviour |
|---|---|
| ~25 years in the switcher at 360 px | wraps; still no sideways scroll |
| tiles below the fold | `loading="lazy"` attribute present |

## Definition of Done

- [ ] `npm run e2e` passes locally at 360 px for both pages
- [ ] `npm test` still excludes `e2e/`
- [ ] lint + typecheck + test + build clean
