---
id: T2
title: "Map the language switch from Issue, article and year addresses to the other archive with a year hint"
layer: "ui"
deps: ["T1"]
blocks: []
acs: ["AC-09"]
files_hint: ["src/components/language-switcher.tsx", "src/components/language-switch-target.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T2 — Map the language switch from Issue, article and year addresses to the other archive with a year hint

## Place in the sequence

- **Blocked by:** T1 — issue-key domain · **Blocks:** — · **Wave:** 2 — needs only the T1 parser; no data, so it runs before the DB-blocked tasks.
- **Lane:** own lane.

## Why (user story)

> **As a** Reader
> **I want** switching the site's language to take me to the archive in that language
> **So that** I keep browsing the paper in the language I chose, without landing on a page that does not exist
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

This task builds the link side of the switch; the archive root resolving the hint is T3 + T10.

## Inlined context

> **Chosen:** Option 1. The link is built from the year in the current address only, so it carries no knowledge of the other language's data and cannot leak it […] the header switcher maps the current path to the other language by a pure function: Issue, article and archive year paths become `<other>/archive?year=YYYY`; every other path keeps its path.
>
> — `adr/0003-switch-language-through-a-year-hint-on-the-archive.md, Decision outcome + option 1, abridged` · full text: [ADR-0003](../adr/0003-switch-language-through-a-year-hint-on-the-archive.md)

> `LanguageSwitcher` — Today it keeps the page path. It gains a pure mapping (ADR-0003) […] every other address keeps its path. Rendering (UA / RU links, current marked) is unchanged | SCR-01, SCR-02, SCR-04 (step 5)
>
> — `screens.md §Changed components, LanguageSwitcher, abridged` · full text: [screens.md](../screens.md)

> Article address: the issue's year and number within the year («2026-11», «2026-07-08») followed by the article title in Latin letters — nested under the Issue key: `/archive/2026-11/<slug>`.
>
> — `sad.md §5 [key] note + article-search spec.md §5 AC-18, abridged` · full text: [sad.md](../sad.md)

**Fallback:** read [ADR-0003](../adr/0003-switch-language-through-a-year-hint-on-the-archive.md) and [screens.md](../screens.md) in full. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-09 — happy path (language switch)

> **Given** a Reader is on the Ukrainian Issue page of №11 of 2026, and the Russian version has published variants in 2026
> **When** the Reader switches the site to Russian
> **Then** the Reader lands on the Russian archive at 2026 — never on the Russian variant of the same Issue, whether or not it exists; when the other language has no published variant in that year, the Reader lands on its archive at its newest year (or on its empty archive, AC-04); the same applies when switching from an article page (checked at roadmap step 5, when article pages exist); on an archive year page the switch keeps the year when the other language has a published variant in it, otherwise it shows that language's newest year
>
> — `spec.md §5, AC-09, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/components/language-switch-target.ts` — pure `switchTarget(pathname)` → `{ pathname: '/archive', query: { year } }` for `/archive/<year>`, `/archive/<issue key>`, `/archive/<issue key>/<slug>`; otherwise the unchanged pathname. Uses `parseArchiveSegment` from `@/modules/issues`. No `next/*` import.
- [ ] `src/components/language-switch-target.test.ts` — the table below.
- [ ] `src/components/language-switcher.tsx` — `href={switchTarget(pathname)}` for the non-current locale; rendering unchanged.

## Edge cases

| Case | Behaviour |
|---|---|
| `/archive/2026-11` | `/archive?year=2026` |
| `/archive/2026-07-08/some-slug` | `/archive?year=2026` |
| `/archive/2025` | `/archive?year=2025` |
| `/archive`, `/archive?year=…` | `/archive` (no hint) |
| `/archive/abc`, `/archive/2026-7` | `/archive` — a malformed segment carries no hint |
| `/subscription`, `/` | path kept |
| current-locale link | unchanged (`href` = current path) |

## Definition of Done

- [ ] unit tests for every edge-case row pass
- [ ] the switch link never contains the issue key of the current page
- [ ] lint + typecheck + test + build clean
