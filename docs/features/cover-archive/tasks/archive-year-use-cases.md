---
id: T3
title: "Add listArchiveYear and resolveArchiveYear use cases over an ArchiveYearReader port"
layer: "app"
deps: ["T1"]
blocks: ["T5"]
acs: ["AC-02", "AC-03", "AC-04", "AC-09", "AC-11"]
files_hint: ["src/modules/issues/application/archive-year.ts", "src/modules/issues/application/archive-year.test.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T3 — Add listArchiveYear and resolveArchiveYear use cases over an ArchiveYearReader port

## Place in the sequence

- **Blocked by:** T1 — issue-key domain · **Blocks:** T5 — archive read repository · **Wave:** 2 — unit-tested with an in-memory fake, so it does not wait for the tables.
- **Lane:** own lane — its port lives in its own file, separate from T4's ports, so T3 and T4 run in parallel.

## Why (user story)

> **As a** Reader
> **I want** to switch the archive to another year and come back to a year by its address
> **So that** I can reach older issues without scrolling through the whole archive
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

This task decides, for a language and a year segment or hint, which year view (or empty archive, or not-found) the page shows.

## Inlined context

> `application/` — use cases; receive ports (repositories, `Embedder`) as arguments.
>
> — `CLAUDE.md §Code layout, application, verbatim` · full text: [CLAUDE.md](../../../../CLAUDE.md)

> application/ listArchiveYear, resolveArchiveYear (hint → year | newest | empty) […]
>
> — `sad.md §5, internal decomposition, abridged` · full text: [sad.md](../sad.md)

> UI->>S: list archive year (ru, key 2025) · S->>S: parses the key strictly as a year · alt not a year → not found · else S->>D: reads the years that have a Published ru variant · alt no Published ru variant in that year (an empty year, 1990, 3000, a year only unpublished variants would fill) → not found · else reads the Published ru variants of 2025 sorted by higher number, and whether uk has a Published variant in 2025 → archive year view (tiles, year list, counterpart year or none)
>
> — `sad.md §6, Flow 4, abridged` · full text: [sad.md](../sad.md)

> Issues->>DB: reads the years that have a Published uk variant · alt 2026 has a Published uk variant → year 2026 · else uk has Published variants, none in 2026 → newest uk year · else nothing Published in uk → empty archive
>
> — `sad.md §6, Flow 2, abridged` · full text: [sad.md](../sad.md)

> **Hard rule:** A malformed key or a non-Published variant raises `NotFoundError`; […] nothing from the address is echoed into the page
>
> — `sad.md §8, Error handling, abridged` · full text: [sad.md](../sad.md)

**Fallback:** read [sad.md](../sad.md) §6 Flows 2–4 in full. Do not guess.

## Data delta

No DB changes. (The port is the read contract T5 implements over `issue` / `issue_variant`.)

## API contract

Internal — no API surface. Port `ArchiveYearReader { publishedYears(lang): number[] /* newest first */; publishedVariantsOfYear(lang, year): IssueKey[] }`; views `ArchiveYearView { year, years, tiles: { key, label, thumbUrl }[], counterpartYear: boolean }` and `ResolvedArchive = { kind: 'year', year } | { kind: 'empty' }`.

## Acceptance criteria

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

This task owns only the counterpart-year flag of AC-11; the Issue-page clauses are T11.

## Checklist

- [ ] `src/modules/issues/application/archive-year.ts` — `ArchiveYearReader` port + views.
- [ ] `listArchiveYear(reader, lang, segment)` — `parseYear` fails → `NotFoundError`; year not in `publishedYears(lang)` → `NotFoundError`; else tiles sorted by `compareIssues`, `years` from the reader, `counterpartYear = publishedYears(otherLanguage(lang)).includes(year)`; `thumbUrl` from `coverPath(lang, key, 'thumb')`.
- [ ] `resolveArchiveYear(reader, lang, hint?)` — no years → `{ kind: 'empty' }`; hint parses and is in the list → that year; otherwise the newest year.
- [ ] `archive-year.test.ts` — an in-memory fake reader; one test per AC above and per edge case.

## Edge cases

| Case | Behaviour |
|---|---|
| segment «2023» with no Published ru variant | `NotFoundError` (never an empty view) |
| segment «1990», «3000», «abcd», «<b>» | `NotFoundError`; the message never contains the segment |
| hint «2023» not in the list, ru has 2026 | `{ kind: 'year', year: 2026 }` |
| hint «abc» or absent | newest year (or empty) — never not-found |
| language has no Published variant | `resolveArchiveYear` → `{ kind: 'empty' }` |
| other language has nothing in the year | `counterpartYear: false` |

## Definition of Done

- [ ] unit tests for AC-02, AC-03, AC-04, the AC-09 hint branches and the AC-11 counterpart flag pass against the fake
- [ ] no Drizzle / `next/*` import in `application/`
- [ ] lint + typecheck + test + build clean
