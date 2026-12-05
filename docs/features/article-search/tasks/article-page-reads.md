---
id: T10
title: "Resolve article addresses and read the article page, its end lists and search cards"
layer: "infra"
deps: ["T1", "T2"]
blocks: ["T12", "T18", "T19"]
acs: ["AC-06", "AC-07", "AC-08", "AC-09", "AC-15b", "AC-18"]
files_hint: ["src/modules/issues/application/article-page.ts", "src/modules/issues/infra/article-page-reader.ts", "src/modules/issues/infra/compose.ts", "src/modules/issues/server.ts", "src/modules/issues/index.ts", "tests/helpers/seed-articles.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T10 — Resolve article addresses and read the article page, its end lists and search cards

## Place in the sequence

- **Blocked by:** T1 — Promote the three staged migrations and declare the seven tables in the issues, search and ingest schemas, T2 — Add slug, tag key, article body and reading-order rules to issues/domain · **Blocks:** T12 — Search by meaning and build passages through the search module, recording the question nowhere, T18 — Build the search page (SCR-01) with ArticleCard, T19 — Build the article page (SCR-02) with ArticleLinkList and its search-engine metadata · **Wave:** 2.
- **Lane:** shares files with T2 (`src/modules/issues/index.ts`), T9 (`src/modules/issues/infra/compose.ts`), T12 (`tests/helpers/seed-articles.ts`) — serialized with them, not parallel.

## Why (user story)

> **As a** Reader
> **I want** to open a search result and read the whole article with the issue it came from and its cover
> **So that** I get the full answer and see which issue of the newspaper it belongs to
>
> — `spec.md §4, US-04, verbatim` · full text: [spec.md](../spec.md)

> **As a** Reader
> **I want** to see, under an article, the other articles of the same issue and similar articles from other issues, and an invitation to subscribe
> **So that** I discover more of the paper and can subscribe to the print edition when I want more
>
> — `spec.md §4, US-05, verbatim` · full text: [spec.md](../spec.md)

This task turns an address into the article a Reader reads, with the lists that keep them reading, and gives search its cards.

## Inlined context

> **Resolving an address.** (language, issue key, slug) → the variant of that language and key → the register row: the article's current slug → the page; an older slug of a live article → a permanent redirect to its current address; removed or unknown → «page not found» (AC-07). Only Published variants are looked up (cover-archive `publishedIn`).
>
> — `adr/0006`, Decision outcome, verbatim · full text: [adr/0006](../adr/0006-keep-every-published-article-address-in-a-register-that-outlives-its-article.md)

> Resolving an address (Flow 3): the register row by (`variant_id`, `slug`). Then `article_id` NULL → not found; `article.slug = slug` → the page; otherwise → a permanent redirect to `article.slug`.
>
> — `data-model.md` §Entities, `article_address`, verbatim · full text: [data-model.md](../data-model.md)

```ts
type ArticlePageInput = { language: Language; key: string; slug: string };   // language = the page's locale
type ArticlePageResult =
  | { kind: 'not_found' }                 // malformed key/slug, no Published variant, unknown slug, removed article
  | { kind: 'moved'; slug: string }       // an older address of a live article
  | { kind: 'page'; article: ArticleView };
type ArticleView = { title; body: Block[]; seoTitle; seoDescription; issue: IssueRef; coverVersion: string;
  more: ArticleLink[];      // every other article of the variant, from the next one, wrapping (AC-08)
  similar: ArticleLink[] }; // ≤ 5 of other Published variants of the same language sharing a tag (AC-08, AC-09)
type ArticleLink = { title: string; slug: string; issue: IssueRef };
type ArticleCard = { articleId; title; language: Language; slug; issue: IssueRef; coverVersion: string };
// cardsFor(articleIds) — in the given order, Published variants only
```
— `contracts/api-sync-report.md §C`, Article + cards, abridged · full text: [api-sync-report.md](../contracts/api-sync-report.md)

> | Visibility | Articles and passages exist only for published articles, written in the publish transaction; […] article reads go through `publishedIn(language)`; nothing of a preview reaches a public page, a list or search |
>
> — `sad.md §8`, Visibility, abridged · full text: [sad.md](../sad.md)

> `seedArticles(db, { variantId, language, articles: [{ title, tags?, body?, slug? }] })` in `tests/helpers/seed-articles.ts` inserts `article` rows in order (position 1 … n), their tags (find-or-create by key), one `article_address` row per article, and passages embedded with the fake `Embedder`. Defaults: titles «Test article 1 …», body one paragraph «Test paragraph.», `seo_title` = title, `seo_description` «Test description.».
>
> — `data-model.md` §Test fixtures, verbatim (passages are added to it by T12) · full text: [data-model.md](../data-model.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

Read-only: `article` (all columns), `article_address`, `article_tag` + `tag` (for «Similar», never returned), `issue` (`year`, `number_low`, `number_high`), `issue_variant` (`language`, `cover_version`, `published_at` via `publishedIn`). Indexes: `article_address_variant_id_slug_pk`, `article_variant_position_uq`, `article_tag_tag_id_idx`, `issue_variant_published_language_idx`.

— `data-model.md` §Indexes, abridged · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface. New in `@/modules/issues/server`: `getArticlePage(input)`, `cardsFor(articleIds)`; types in `@/modules/issues`.

## Acceptance criteria

### AC-06 — happy path

> **Given** an article of a published Language variant
> **When** a Reader opens it from a search result
> **Then** the Reader sees the article title, its full text with its paragraphs and sub-headings, the cover of its Language variant, the issue number and year, and at the end of the text the Subscribe call together with an offer to order the whole issue by phone, showing the editorial office's phone number
>
> — `spec.md §5, AC-06, verbatim` · full text: [spec.md](../spec.md)

### AC-07 — error

> **Given** an article address that never existed or whose article was removed by a re-upload
> **When** a Reader opens it
> **Then** the Reader sees a «page not found» page in the site's language that offers search and the issue archive
>
> — `spec.md §5, AC-07, verbatim` · full text: [spec.md](../spec.md)

### AC-08 — happy path

> **Given** a Reader reads an article of the Russian variant of Issue №11 that is tagged «Бронхит»
> **When** the Reader reaches the end of the article
> **Then** the Reader sees the Subscribe call, a «More from this issue» list of the 10 articles that follow this one in the same Language variant in the order they appear in the paper (continuing from the variant's start after its last article) with a «show all» control that expands it to every other article of the variant in paper order, and a «Similar articles» list of up to 5 Russian-variant articles from other issues that share at least one tag, those sharing the most tags first and, among equals, those from newer issues first; a list with nothing to show is not displayed
>
> — `spec.md §5, AC-08, verbatim` · full text: [spec.md](../spec.md)

### AC-09 — domain invariant (one language per page)

> **Given** an article of the Ukrainian variant
> **When** the Reader sees «More from this issue» and «Similar articles»
> **Then** every article listed belongs to a Ukrainian variant — the site never mixes Language variants in these lists, and an article never lists itself
>
> — `spec.md §5, AC-09, verbatim` · full text: [spec.md](../spec.md)

### AC-15b — domain invariant (unique addresses)

> **Given** two articles of one Language variant have the same title (for example two «БРОНХИТ» letters in the same issue)
> **When** the Admin publishes the variant
> **Then** each article gets its own address, and no address ever leads to two articles or silently switches to a different article; an address that was ever published is never given to another article — a removed article's address stays «page not found» (AC-07), a renamed article's old address keeps leading to it, and a later article with the same title gets a different address
>
> — `spec.md §5, AC-15b, verbatim` · full text: [spec.md](../spec.md)

### AC-18 — happy path

> **Given** a published article
> **When** a Reader copies its address, or a search engine visits the site
> **Then** the article has exactly one public address, on the site version of its Language variant's language (Ukrainian-variant articles on the Ukrainian version, Russian-variant articles on the Russian version); the address is readable — the issue's year and number within the year (as in the archive, e.g. «2026-11» for Issue №11 of 2026, «2026-03» for №3 and «2026-07-08» for the double issue №7–8 — the number always two digits — never the month, since two issues may come out in one month; see issue-create) followed by the article title written in Latin letters (transliterated, lower case, words joined by hyphens, cut at a whole word to at most 60 characters), never an internal number — and opens the same article for anyone who follows it, and article pages are open to search engines while search result pages ask search engines not to list them
>
> — `spec.md §5, AC-18, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/modules/issues/application/article-page.ts` — `getArticlePage` over an `ArticlePageReader` port: strict `parseIssueKey` + slug pattern (`^[a-z0-9]+(-[a-z0-9]+)*$`, ≤ 60) first; then resolve; then `moreFromIssue` / `rankSimilar` (T2).
- [ ] `src/modules/issues/infra/article-page-reader.ts` — Drizzle reads using `publishedIn(language)` from `published-in.ts`; similar candidates with shared-tag counts in one query.
- [ ] `cardsFor` in the same reader (one query, order restored in code).
- [ ] `tests/helpers/seed-articles.ts` — `seedArticles` without passages (T12 adds them).
- [ ] Wire in `compose.ts`, export from `server.ts` / types from `index.ts`; integration tests.

## Edge cases

| Case | Behaviour |
|---|---|
| `2026-1` key, `Bronhit` slug, a 61-char slug | `not_found` before any query |
| ru article requested on the uk locale | `not_found` (no uk variant has it) |
| Old slug of a renamed article | `moved` with the current slug |
| Slug of a removed article | `not_found` |
| Variant not Published | `not_found` for every slug |
| Similar candidate in the same variant | Never listed (other issues only) |
| An article sharing no tag | `similar` empty |
| `cardsFor` with an id of a removed article | Left out |

## Definition of Done

- [ ] Integration tests cover every Edge case row and the AC-08 order on a seeded ru variant of №11
- [ ] No query reads `published_at` outside `published-in.ts`
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
