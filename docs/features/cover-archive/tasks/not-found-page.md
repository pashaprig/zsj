---
id: T9
title: "Build the minimal localized «page not found» page with the archive link"
layer: "ui"
deps: []
blocks: ["T10"]
acs: ["AC-03", "AC-06"]
files_hint: ["src/app/[locale]/not-found.tsx", "messages/uk.json", "messages/ru.json"]
owner: "Pavlo"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T9 — Build the minimal localized «page not found» page with the archive link

## Place in the sequence

- **Blocked by:** — · **Blocks:** T10 — archive pages · **Wave:** 1 — reads no data.
- **Lane:** shares `messages/*.json` with T8, T10, T11 — serialized.

## Why (user story)

> **As a** Reader
> **I want** to switch the archive to another year and come back to a year by its address
> **So that** I can reach older issues without scrolling through the whole archive
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

This task gives every wrong archive address one honest, localized dead end that leads back to the archive.

## Inlined context

> | default (step 4) | `notFound()` from SCR-01 (error) or SCR-02 (error). HTTP 404 in the site's language: heading «page not found», one muted sentence, a link to the archive (`/archive` → newest year, or the empty archive). AC-03, AC-06, AC-07 […] — step 4 offers the archive link only | `SiteHeader`, `Button` (`asChild`) + `Link` |
> | default + search (step 5) | […] **Built by article-search, not by this feature** |
>
> — `screens.md §SCR-03, abridged` · full text: [screens.md](../screens.md)

> **Decision override: the «page not found» page is built at step 4 but stays owned by article-search** — […] cover-archive builds a minimal localized version with the archive link; article-search keeps ownership and completes it (the search link) at step 5
>
> — `sad.md §1, decision override, abridged` · full text: [sad.md](../sad.md)

> **Hard rule:** nothing from the address is echoed into the page
>
> — `sad.md §8, Error handling, abridged` · full text: [sad.md](../sad.md)

**Fallback:** read [screens.md](../screens.md) SCR-03. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. (HTTP 404 page.)

## Acceptance criteria

### AC-03 — error (a year with nothing to show)

> **Given** no Russian variant of 2023 is published
> **When** a Reader opens the Russian archive address for 2023, or for a year that is not a year of the paper (for example 1990, 3000 or a word)
> **Then** the Reader sees the site's «page not found» page in the site's language, which offers the archive and search (article-search AC-07); the archive never shows an empty year
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

### AC-06 — error (an address that is not an Issue)

> **Given** Issue №11 of 2026 has a published Russian variant and the double issue №7–8 of 2026 has one too
> **When** a Reader opens a Russian Issue page address that does not match a published Russian variant — a number that was never created, a number without its two digits, only one number of a double issue («2026-07» or «2026-08», issue-create §1), or text that is not a year and number
> **Then** the Reader sees the «page not found» page that offers the archive and search, and is never taken to a different Issue
>
> — `spec.md §5, AC-06, verbatim` · full text: [spec.md](../spec.md)

Step 4 delivers the archive link of these ACs; the search link is article-search's (step 5).

## Checklist

- [ ] `src/app/[locale]/not-found.tsx` — h1, one muted sentence, `Button asChild` + `Link href="/archive"`; strings via `getTranslations`.
- [ ] `messages/uk.json` + `messages/ru.json` — `NotFound.title`, `NotFound.body`, `NotFound.toArchive`.
- [ ] render test: Ukrainian and Russian text, archive link.

## Edge cases

| Case | Behaviour |
|---|---|
| `notFound()` under `/ru/archive/…` | Russian page, HTTP 404 |
| address containing markup | the page shows none of it |

## Definition of Done

- [ ] render test passes for both locales; the archive link resolves to `/archive` (uk) and `/ru/archive` (ru)
- [ ] uk/ru key parity smoke test passes
- [ ] lint + typecheck + test + build clean
