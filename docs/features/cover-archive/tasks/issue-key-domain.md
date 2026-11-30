---
id: T1
title: "Add issue-key and year parsing, label formatting and the sort key to issues/domain"
layer: "domain"
deps: []
blocks: ["T2", "T3", "T4", "T8"]
acs: ["AC-01", "AC-03", "AC-06", "AC-11"]
files_hint: ["src/modules/issues/domain/", "src/modules/issues/index.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T1 — Add issue-key and year parsing, label formatting and the sort key to issues/domain

## Place in the sequence

- **Blocked by:** — · **Blocks:** T2 — language-switch year hint, T3 — archive-year use cases, T4 — Issue page and Cover use cases, T8 — shared archive components · **Wave:** 1 — pure domain, no I/O, everything else builds on it.
- **Lane:** own lane (exports go through `src/modules/issues/index.ts`; T7 later wires use cases there — no overlap in time).

## Why (user story)

> **As a** Reader
> **I want** each issue and each archive year to have a stable, readable address that shows the Cover when shared and that search engines can list
> **So that** I and others can come back to an issue later or arrive at it straight from a search engine
>
> — `spec.md §4, US-05, verbatim` · full text: [spec.md](../spec.md)

This task gives every later layer one strict parser for the address segment and one formatter for «№7–8, 2026», so a bad address is «not found» before any query runs.

## Inlined context

> **Readable, strictly parsed addresses** — `/archive` (newest year; optional `year` hint), `/archive/2026` (year page), `/archive/2026-11` and `/archive/2026-07-08` (Issue page), with Russian under `/ru` (ADR-0006) […] One dynamic segment is parsed by a domain function into «year» or «issue key»; anything else — a number without two digits, one half of a double issue, non-consecutive numbers, text — is «page not found» before any query runs.
>
> — `sad.md §4, strategic choice 4, abridged` · full text: [sad.md](../sad.md)

> | Addresses / IDs | Issue key «YYYY-NN» or «YYYY-NN-NN» (consecutive numbers), year «YYYY»; strict parse in `issues/domain`; never an internal id; one address per page |
> | Internationalisation | […] «№7–8, 2026» formatted by one domain function shared with the Admin list (issue-create AC-07) |
>
> — `sad.md §8, Addresses / IDs + Internationalisation rows, abridged` · full text: [sad.md](../sad.md)

> - the issue key «2026-07-08» parses to (`year` 2026, `number_low` 7, `number_high` 8) and maps to exactly one row;
> - «2026-07» parses to (2026, 7, 7) and must not match the double issue (spec AC-06). The lookup compares both numbers, never `number_high` alone.
>
> — `data-model.md §Entities, issue «What the archive relies on», verbatim` · full text: [data-model.md](../data-model.md)

> `year` 2002 … next calendar year (issue-create AC-02); `number_low` 1 … 24; `number_high` equals `number_low` for a single issue, `number_low + 1` for a double issue. This is the sort key: «a double issue sorts by its higher number»
>
> — `data-model.md §Entities, table issue, abridged` · full text: [data-model.md](../data-model.md)

> **Hard rule:** `domain/` — pure types and rules: no I/O, no `next/*`, no Drizzle.
>
> — `CLAUDE.md §Code layout, domain, verbatim` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. (Public module exports: `parseArchiveSegment`, `parseIssueKey`, `parseYear`, `formatIssueKey`, `formatIssueLabel`, `compareIssues`, `coverPath`, the `Language` / `CoverSize` types.)

## Acceptance criteria

### AC-01 — happy path

> **Given** the Russian variants of Issues №9, №10 and the double issue №7–8 of 2026 are published, and a Reader is on the Russian version of the site
> **When** the Reader opens the archive
> **Then** the Reader sees the newest year that has a published Russian variant (2026) and its tiles, newest first — №10, №9, №7–8 (a double issue sorts by its higher number) — each showing the variant's Cover thumbnail and its number and year («№7–8, 2026»); every tile opens that variant's Issue page; the page also shows one Subscribe call
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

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

### AC-11 — happy path (addresses and sharing)

> **Given** the Russian variant of Issue №11 of 2026 is published
> **When** a Reader copies its Issue page address, shares it, or a search engine visits the archive
> **Then** the Issue page has exactly one address on the Russian version of the site, built from the year and the two-digit number(s) — «2026-11», «2026-03», «2026-07-08» for a double issue, never an internal number — which opens the same page for anyone; a shared link previews with the variant's Cover, the paper's name and «№11, 2026» in the language of the variant; the archive year pages and Issue pages are open to search engines, and each archive year page names its counterpart year page in the other language for search engines when that year has a published variant there
>
> — `spec.md §5, AC-11, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/modules/issues/domain/issue-key.ts` — `IssueKey { year, low, high }`; `parseIssueKey(text)` accepts only `^\d{4}-\d{2}(-\d{2})?$` with `high = low + 1` for the double form, `1 ≤ low ≤ 24`; returns `null` otherwise.
- [ ] same file — `parseYear(text)` accepts only `^\d{4}$` within 2002 … next calendar year (clock passed in, no `Date.now()` hidden inside); `parseArchiveSegment(text)` → `{ kind: 'year' } | { kind: 'issue' } | null`.
- [ ] same file — `formatIssueKey(key)` → «2026-03» / «2026-07-08»; `formatIssueLabel(key)` → «№3, 2026» / «№7–8, 2026» (en dash); `compareIssues` sorts by (`year`, `high`) descending.
- [ ] `src/modules/issues/domain/language.ts` — `Language = 'uk' | 'ru'`, `isLanguage`, `otherLanguage`; `CoverSize = 'full' | 'thumb'`, `parseCoverSize`; `coverPath(language, key, size)` → `/covers/<lang>/<key>/<size>`.
- [ ] `*.test.ts` beside each file; export the helpers from `src/modules/issues/index.ts`.

## Edge cases

| Case | Behaviour |
|---|---|
| «2026-7», «26-11», «2026-011» | `null` (two-digit numbers, four-digit year only) |
| «2026-07-09», «2026-08-07» | `null` (double issue must be consecutive, ascending) |
| «2026-00», «2026-25» | `null` (numbers 1 … 24) |
| «1990», «3000», «abcd», «<script>» | `parseYear` → `null` |
| «2026-07» vs stored №7–8 | parses to (2026, 7, 7) — never equal to (2026, 7, 8) |
| `formatIssueKey(parseIssueKey(s))` | round-trips to `s` for every valid `s` |

## Definition of Done

- [ ] unit tests cover every row of the edge-case table and the AC-01 sort order (№10, №9, №7–8)
- [ ] no import of `next/*`, Drizzle or `fs` under `issues/domain`
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build clean
