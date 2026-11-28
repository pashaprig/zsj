---
id: T5
title: "Implement publishedIn(language) and the Drizzle archive read repository with seed helpers"
layer: "infra"
deps: ["T3", "T4"]
blocks: ["T7"]
acs: ["AC-01", "AC-07", "AC-08"]
files_hint: ["src/modules/issues/infra/published-in.ts", "src/modules/issues/infra/archive-repository.ts", "src/modules/issues/infra/archive-repository.int.test.ts", "tests/helpers/seed-issues.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "blocked"
step: "external — needs issue/issue_variant (issue-create) and article + published_at (article-search) tables in drizzle/"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T5 — Implement publishedIn(language) and the Drizzle archive read repository with seed helpers

## Place in the sequence

- **Blocked by:** T3 — archive-year use cases, T4 — Issue page and Cover use cases · **Blocks:** T7 — wire issues public API · **Wave:** 3.
- **External blocker (owner decision 2026-11-28):** cover-archive creates no tables. Start only when the live `drizzle/` tree has `issue`, `issue_variant` (issue-create) and `article` + the publication marker (article-search), re-exported from `src/shared/db/schema.ts`. Then set `status: todo`.
- **Lane:** own lane.

## Why (user story)

> **As a** Reader
> **I want** to see the Covers of the published issues in the language of the site version I use, newest first
> **So that** I recognise the issues I know and pick one to look into
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task is the single place where «Published variant of language L» becomes SQL.

## Inlined context

> | Visibility | The «Published variant of language L» rule is defined in `issues/domain` and executed by one reusable SQL condition `publishedIn(language)` in `issues/infra`; every archive query, previous/next, the year list and the Cover route use that condition, never a copy and never post-filtering; QG-1 integration tests pin it to the rule |
>
> — `sad.md §8, Visibility, verbatim` · full text: [sad.md](../sad.md)

> **How verify:** integration tests on PGlite seeding Published, unpublished and other-language variants — assert tile lists, the year list and previous/next; assert that the unpublished and the never-created address give identical status and body, for pages and for the Cover route.
>
> — `sad.md §10, QG-1, verbatim` · full text: [sad.md](../sad.md)

> The archive therefore reads `article` only through a variant that matches `publishedIn(language)`, and never filters on an article-level flag.
>
> — `data-model.md §Entities, article «What the archive relies on», abridged` · full text: [data-model.md](../data-model.md)

> - `seedIssue(db, { year, numbers: [7, 8], variants: [{ language: 'ru', published: true, articles: 3 }] })` — creates an Issue with its variants and, for Published variants, `articles` rows titled «Test article 1 …». The test data uses no names or contact details.
> - QG-1 visibility mix — Published, unpublished and other-language variants of the same year and numbers (spec AC-07, AC-08), built from `seedIssue`.
>
> — `data-model.md §Test fixtures, abridged` · full text: [data-model.md](../data-model.md)

> **Hard rule:** only `src/modules/*/infra/` touches Drizzle. […] integration `*.int.test.ts` use `createTestDb()` (`tests/helpers/db.ts`, fresh PGlite + pgvector + all migrations).
>
> — `CLAUDE.md §Conventions, DB + Tests, abridged` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** the owners' real column names win over this proposal — read [data-model.md](../data-model.md) and the live `src/shared/db/schema.ts`. Do not guess.

## Data delta

Read-only — the schema is created by issue-create / article-search, not here.

| Table.column | Type | Use |
|---|---|---|
| `issue.year`, `number_low`, `number_high` | smallint | key lookup (both numbers compared), order by (`year`, `number_high`) |
| `issue_variant.issue_id`, `language` | uuid, text | join, language filter |
| `issue_variant.published_at` | timestamptz NULL | `publishedIn`: `published_at IS NOT NULL` |
| `article.variant_id`, `position`, `title`, `slug` | — | titles in paper order |

Indexes relied on: `issue_year_number_high_uq`, `issue_variant_issue_language_uq`, `issue_variant_published_language_idx` (partial), `article_variant_position_uq`.

— `data-model.md §Entities + §Indexes, abridged` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface. Implements `ArchiveYearReader` (T3) and `IssuePageReader` (T4).

## Acceptance criteria

### AC-01 — happy path

> **Given** the Russian variants of Issues №9, №10 and the double issue №7–8 of 2026 are published, and a Reader is on the Russian version of the site
> **When** the Reader opens the archive
> **Then** the Reader sees the newest year that has a published Russian variant (2026) and its tiles, newest first — №10, №9, №7–8 (a double issue sorts by its higher number) — each showing the variant's Cover thumbnail and its number and year («№7–8, 2026»); every tile opens that variant's Issue page; the page also shows one Subscribe call
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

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

## Checklist

- [ ] `src/modules/issues/infra/published-in.ts` — `publishedIn(language)` returns one Drizzle SQL condition; the only place `published_at` is tested.
- [ ] `src/modules/issues/infra/archive-repository.ts` — `createArchiveRepository(db)` implementing `publishedYears`, `publishedVariantsOfYear`, `findPublishedVariant` (matches `year`, `number_low` **and** `number_high`), `articlesOf` (order by `position`), `neighbours` (nearest Published of the language before / after by (`year`, `number_high`), across years).
- [ ] `tests/helpers/seed-issues.ts` — `seedIssue` (reuse the owners' helper if one exists) + `seedVisibilityMix`.
- [ ] `archive-repository.int.test.ts` — QG-1 on `createTestDb()`.

## Edge cases

| Case | Behaviour |
|---|---|
| ru №12 unpublished between Published №11 and №13 | `neighbours(ru, 11).next` = №13 |
| №24 of 2025 and №1 of 2026 Published | they are each other's neighbours |
| uk variant Published, ru not, same Issue | absent from every ru query |
| year filled only by an unpublished variant | absent from `publishedYears` |
| key (2026, 7, 7) with stored №7–8 | `findPublishedVariant` → null |

## Definition of Done

- [ ] QG-1 integration test passes: tiles, years and previous/next show only Published variants of the language; №7–8 order is AC-01's
- [ ] `grep published_at src/modules/issues/infra` hits only `published-in.ts`
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build clean
