---
id: T10
title: "Build the archive root and archive year pages (SCR-01) with the year-hint redirect and alternates"
layer: "ui"
deps: ["T7", "T8", "T9"]
blocks: ["T11"]
acs: ["AC-01", "AC-02", "AC-03", "AC-04", "AC-09", "AC-11"]
files_hint: ["src/app/[locale]/archive/page.tsx", "src/app/[locale]/archive/[key]/page.tsx", "src/components/archive-year-view.tsx", "messages/uk.json", "messages/ru.json"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T10 — Build the archive root and archive year pages (SCR-01) with the year-hint redirect and alternates

## Place in the sequence

- **Blocked by:** T7 — wire issues public API, T8 — shared components, T9 — not-found page · **Blocks:** T11 — Issue page · **Wave:** 5.
- **Lane:** shares `src/app/[locale]/archive/[key]/page.tsx` with T11 and `messages/*.json` with T8, T9, T11 — serialized; this task creates `[key]/page.tsx` with the year branch, T11 adds the Issue branch.

## Why (user story)

> **As a** Reader
> **I want** to switch the archive to another year and come back to a year by its address
> **So that** I can reach older issues without scrolling through the whole archive
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

This task puts SCR-01 on screen: newest year, year pages, empty archive, and the hint redirect.

## Inlined context

> | default | heading with the year; YearSwitcher […]; IssueTiles […]; one SubscribeCall after the tiles |
> | empty | No Published variant in this language at all, on the archive root (with or without a year hint). Heading without a year, «issues will appear here soon», SubscribeCall; no YearSwitcher, no tiles |
> | error | […] the page raises `NotFoundError` → `notFound()` → **SCR-03**. Nothing from the address is echoed |
> | redirect | The archive root with a year hint `?year=YYYY` […]: redirects to `/archive/YYYY` when that year has a Published variant in this language, otherwise to the newest year; renders the **empty** state when the language has nothing Published |
>
> — `screens.md §SCR-01, states, abridged` · full text: [screens.md](../screens.md)

> **Chosen:** Option 1. […] Each archive route opts out of Next.js static rendering explicitly.
>
> — `adr/0001-render-archive-pages-per-request-without-page-cache.md + sad.md §4 choice 1, abridged` · full text: [ADR-0001](../adr/0001-render-archive-pages-per-request-without-page-cache.md)

> | Search engines / previews | `generateMetadata`: […] archive year pages declare their counterpart year page only when that language has a Published variant there; […] all pages indexable; no sitemap in v1 |
>
> — `sad.md §8, Search engines / previews, abridged` · full text: [sad.md](../sad.md)

> **Hard rule:** Next.js renders an archive route statically because it sees no dynamic API, freezing the archive so new publications never appear | High | Every archive route and the Cover route opt out of static rendering explicitly (ADR-0001)
>
> — `sad.md §11, risk 1, abridged` · full text: [sad.md](../sad.md)

> **Hard rule:** Next.js APIs only in `src/app/`; pages map `NotFoundError` to `notFound()`.
>
> — `CLAUDE.md §Code layout + §Conventions, abridged` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** read [screens.md](../screens.md) SCR-01 and [sad.md](../sad.md) §6 Flows 2–4. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. Pages: `GET /archive[?year=YYYY]`, `GET /archive/{year}` (Russian under `/ru`); calls `resolveArchiveYear`, `listArchiveYear` from `@/modules/issues`.

## Acceptance criteria

### AC-01 — happy path

> **Given** the Russian variants of Issues №9, №10 and the double issue №7–8 of 2026 are published, and a Reader is on the Russian version of the site
> **When** the Reader opens the archive
> **Then** the Reader sees the newest year that has a published Russian variant (2026) and its tiles, newest first — №10, №9, №7–8 (a double issue sorts by its higher number) — each showing the variant's Cover thumbnail and its number and year («№7–8, 2026»); every tile opens that variant's Issue page; the page also shows one Subscribe call
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

### AC-02 — happy path (years)

> **Given** Russian variants are published for 2024, 2025 and 2026, and none for 2023
> **When** a Reader on the Russian archive switches to 2025
> **Then** the Reader sees the published Russian variants of 2025 in the same form as AC-01; the year switcher lists 2026, 2025 and 2024 only, newest first, with the shown year marked; the year page has its own address with the year, which opens the same view when bookmarked or shared, and the archive's own address always shows the newest year
>
> — `spec.md §5, AC-02, verbatim` · full text: [spec.md](../spec.md)

### AC-03 — error (a year with nothing to show)

> **Given** no Russian variant of 2023 is published
> **When** a Reader opens the Russian archive address for 2023, or for a year that is not a year of the paper (for example 1990, 3000 or a word)
> **Then** the Reader sees the site's «page not found» page in the site's language, which offers the archive and search (article-search AC-07); the archive never shows an empty year
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

### AC-04 — happy path (empty archive)

> **Given** no variant in the language of the site version has been published yet
> **When** a Reader opens the archive
> **Then** the Reader sees that issues will appear here soon and the Subscribe call, with no year switcher and no empty tiles
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

### AC-09 — happy path (language switch)

> **Given** a Reader is on the Ukrainian Issue page of №11 of 2026, and the Russian version has published variants in 2026
> **When** the Reader switches the site to Russian
> **Then** the Reader lands on the Russian archive at 2026 — never on the Russian variant of the same Issue, whether or not it exists; when the other language has no published variant in that year, the Reader lands on its archive at its newest year (or on its empty archive, AC-04); the same applies when switching from an article page (checked at roadmap step 5, when article pages exist); on an archive year page the switch keeps the year when the other language has a published variant in it, otherwise it shows that language's newest year
>
> — `spec.md §5, AC-09, verbatim` · full text: [spec.md](../spec.md)

### AC-11 — happy path (addresses and sharing)

> **Given** the Russian variant of Issue №11 of 2026 is published
> **When** a Reader copies its Issue page address, shares it, or a search engine visits the archive
> **Then** the Issue page has exactly one address on the Russian version of the site, built from the year and the two-digit number(s) — «2026-11», «2026-03», «2026-07-08» for a double issue, never an internal number — which opens the same page for anyone; a shared link previews with the variant's Cover, the paper's name and «№11, 2026» in the language of the variant; the archive year pages and Issue pages are open to search engines, and each archive year page names its counterpart year page in the other language for search engines when that year has a published variant there
>
> — `spec.md §5, AC-11, verbatim` · full text: [spec.md](../spec.md)

This task owns the year-page clauses of AC-11; the Issue-page clauses are T11.

## Checklist

- [ ] `src/components/archive-year-view.tsx` — h1 «Архів номерів · 2026», `YearSwitcher`, grid of `IssueTile` (first row eager), `SubscribeCall`; empty variant without year / switcher / tiles.
- [ ] `src/app/[locale]/archive/page.tsx` — `export const dynamic = 'force-dynamic'`; `?year` present → `resolveArchiveYear` → `redirect('/archive/<year>')` (307) or empty view; absent → newest-year view, or empty.
- [ ] `src/app/[locale]/archive/[key]/page.tsx` — `force-dynamic`; `parseArchiveSegment` → year branch → `listArchiveYear`; `NotFoundError` → `notFound()`; anything else → `notFound()` (Issue branch is T11).
- [ ] `generateMetadata` for year pages: title, `alternates.languages` with the other language's year page only when `counterpartYear`, absolute via `SITE_URL`.
- [ ] `messages/*.json` — `Archive.title`, `Archive.empty`, same keys in both.
- [ ] render/integration tests per AC on seeded `createTestDb()` (helpers from T5).

## Edge cases

| Case | Behaviour |
|---|---|
| `/ru/archive?year=2023`, ru has 2026 only | 307 → `/ru/archive/2026` |
| `/archive?year=<script>` | treated as no hint; no echo |
| `/archive?year=2026`, uk has nothing | empty state, no redirect |
| `/archive/2023` empty year | 404 SCR-03 |
| other language has nothing in the year | no `alternates.languages` entry |

## Definition of Done

- [ ] tests for AC-01, AC-02, AC-03, AC-04, the AC-09 redirect branches and the AC-11 counterpart hint pass
- [ ] both archive routes are dynamic (`next build` output marks them `ƒ`)
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build clean
