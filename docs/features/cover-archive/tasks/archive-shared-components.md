---
id: T8
title: "Build the IssueTile, YearSwitcher and SubscribeCall components"
layer: "ui"
deps: ["T1"]
blocks: ["T10"]
acs: ["AC-01"]
files_hint: ["src/components/issue-tile.tsx", "src/components/year-switcher.tsx", "src/components/subscribe-call.tsx", "messages/uk.json", "messages/ru.json"]
owner: "Pavlo"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T8 — Build the IssueTile, YearSwitcher and SubscribeCall components

## Place in the sequence

- **Blocked by:** T1 — issue-key domain · **Blocks:** T10 — archive pages · **Wave:** 2 — props-driven, no data, so it does not wait for the tables.
- **Lane:** shares `messages/uk.json` + `messages/ru.json` with T9, T10, T11 — serialized.

## Why (user story)

> **As a** Reader
> **I want** to see the Covers of the published issues in the language of the site version I use, newest first
> **So that** I recognise the issues I know and pick one to look into
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task builds the three reusable pieces SCR-01 and SCR-02 are made of.

## Inlined context

> | default | […] Heading with the year; YearSwitcher listing only the years with a Published variant of this language, newest first, the shown year marked (`aria-current`); IssueTiles of that year newest first […]; one SubscribeCall after the tiles. AC-01, AC-02, AC-08 | `SiteHeader`, `YearSwitcher` (NEW), `IssueTile` (NEW) × N, `SubscribeCall` (NEW), `Link` |
>
> — `screens.md §SCR-01, state default, abridged` · full text: [screens.md](../screens.md)

> - **Tile:** the whole tile is one link to the Issue page (SCR-02); the thumbnail's `alt` is the caption («№7–8, 2026»); the caption comes from the shared domain formatter (issue-create AC-07). Plain `<img>` with `width` / `height`, no Next.js image optimizer (sad.md §8 Images).
> - **Page weight:** the first row of tiles loads eagerly, the rest with `loading="lazy"` (spec §6, ≤ 1.6 MB for 24 issues).
>
> — `screens.md §SCR-01, Notes, verbatim` · full text: [screens.md](../screens.md)

> | `IssueTile` | […] reused by search results (step 5) and the home page (step 7) — so it must exist once, not as page-local markup |
> | `YearSwitcher` | […] plain server-rendered links work without JavaScript and keep every year crawlable |
> | `SubscribeCall` | […] one component holds the call so its destination can switch from the «Subscription» page to the Admin's external address in one place […]; used on SCR-01 and SCR-02 |
>
> — `screens.md §New components, abridged` · full text: [screens.md](../screens.md)

> **Reuse:** `Button` (`src/components/ui/button.tsx`, variants `default` / `outline` / `link`, `asChild`), `Link` from `@/i18n/navigation`, tokens in `src/app/globals.css`; 2 tiles per row at 360 px, 3 at ≥640 px, 4 at ≥768 px.
>
> — `screens.md §Source + SCR-01 wireframe, abridged` · full text: [screens.md](../screens.md)

> **Hard rule:** UI strings only in `messages/uk.json` + `messages/ru.json` (same keys — the smoke test checks). Use `Link` from `@/i18n/navigation` for public links — never hand-prefix a locale.
>
> — `CLAUDE.md §Conventions, i18n, abridged` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** read [screens.md](../screens.md) SCR-01 / SCR-02 wireframes. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. Props: `IssueTile { href, label, thumbUrl, eager }`; `YearSwitcher { years, current }`; `SubscribeCall {}`.

## Acceptance criteria

### AC-01 — happy path

> **Given** the Russian variants of Issues №9, №10 and the double issue №7–8 of 2026 are published, and a Reader is on the Russian version of the site
> **When** the Reader opens the archive
> **Then** the Reader sees the newest year that has a published Russian variant (2026) and its tiles, newest first — №10, №9, №7–8 (a double issue sorts by its higher number) — each showing the variant's Cover thumbnail and its number and year («№7–8, 2026»); every tile opens that variant's Issue page; the page also shows one Subscribe call
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/components/issue-tile.tsx` — one `Link` wrapping `<img width height alt={label} loading={eager ? 'eager' : 'lazy'}>` + caption.
- [ ] `src/components/year-switcher.tsx` — `<nav>` of `Link`s to `/archive/<year>`, current with `aria-current="page"`, wraps.
- [ ] `src/components/subscribe-call.tsx` — `Button asChild` + `Link href="/subscription"`, text from `messages`.
- [ ] `messages/uk.json` + `messages/ru.json` — `Archive.subscribe`, `Archive.years` (nav label), same keys in both.
- [ ] render tests (`*.test.tsx`) for each component.

## Edge cases

| Case | Behaviour |
|---|---|
| label with markup characters | rendered as text, never as HTML |
| ~25 years in the switcher | wraps to several lines at 360 px, no sideways scroll |
| `eager: false` | `loading="lazy"`; `width`/`height` always set |

## Definition of Done

- [ ] render tests: tile is one link with `alt` = label; switcher marks the current year; SubscribeCall links to `/subscription`
- [ ] uk/ru key parity smoke test passes
- [ ] lint + typecheck + test + build clean
