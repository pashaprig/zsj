---
id: T9
title: "Write a variant's article set in the publish transaction and read published articles, tags and counts"
layer: "infra"
deps: ["T1", "T2"]
blocks: ["T13", "T14", "T15", "T20"]
acs: ["AC-13b", "AC-14", "AC-15", "AC-15b"]
files_hint: ["src/modules/issues/application/article-ports.ts", "src/modules/issues/infra/article-set-writer.ts", "src/modules/issues/infra/article-admin-reads.ts", "src/modules/issues/infra/compose.ts", "src/modules/issues/server.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T9 — Write a variant's article set in the publish transaction and read published articles, tags and counts

## Place in the sequence

- **Blocked by:** T1 — Promote the three staged migrations and declare the seven tables in the issues, search and ingest schemas, T2 — Add slug, tag key, article body and reading-order rules to issues/domain · **Blocks:** T13 — Upload a Word file into this session's preview and read the preview views, T14 — Apply preview corrections and suggest tags through ingest use cases, T15 — Publish a variant all-or-nothing under the variant lock, with the publish check, T20 — Build the upload page (SCR-08) and link it from the list of Issues · **Wave:** 2.
- **Lane:** shares files with T10 (`src/modules/issues/infra/compose.ts`) — serialized with them, not parallel.

## Why (user story)

> **As an** Admin
> **I want** to give each article its tags and publish all of the variant's articles together
> **So that** the whole variant becomes readable and searchable in one step, with «Similar articles» working from day one
>
> — `spec.md §4, US-07, verbatim` · full text: [spec.md](../spec.md)

> **As an** Admin
> **I want** to upload a corrected Word file for a variant that is already published and replace its articles after confirming
> **So that** fixing a typo doesn't leave duplicates in search or break the links Readers already shared
>
> — `spec.md §4, US-08, verbatim` · full text: [spec.md](../spec.md)

This task is the only code that writes Readers' articles — inside the transaction the publish use case (T15) holds — plus the reads the preview needs about what is already published.

## Inlined context

> `issues` owns the tables of the published article set — articles with their text and paper position, tags, the search-engine title and description, and the address register (ADR-0006) — plus the article-page reads […], tag suggestions, and the `ArticleCounts` implementation for the Admin list. It exposes a writer that replaces a variant's article set inside a given transaction.
>
> — `adr/0001`, Decision outcome, abridged · full text: [adr/0001](../adr/0001-own-articles-in-issues-and-passages-in-search-publish-in-one-transaction.md)

> **Publishing and replacing.** A first publish adds one row per article. In a replacement (inside the publish transaction), a matched article keeps its id, tags and search-engine fields (AC-15); if its new title gives a new slug, a row is added and the old one keeps pointing to the article; an unmatched article is deleted and its rows are marked removed; a new article gets a fresh row. Nothing is ever deleted from the register.
>
> — `adr/0006`, Decision outcome, verbatim · full text: [adr/0006](../adr/0006-keep-every-published-article-address-in-a-register-that-outlives-its-article.md)

> **Replacement rule:** a matched article moves to a new position inside one transaction. Because the unique index is not deferrable, the writer first moves the kept articles out of the way (`position = -position`) and then writes their final positions.
> Find-or-create a tag at publish: `INSERT … ON CONFLICT (language, key) DO NOTHING`, then select. […]
> Tag suggestions: the tags of one language whose key matches the typed text and that at least one article uses (`EXISTS` on `article_tag`).
> **Lifecycle:** tags are never deleted.
>
> — `data-model.md` §Entities, `article` and `tag`, abridged · full text: [data-model.md](../data-model.md)

> | Publication marker | `issue_variant.published_at` set by the first publish inside `withLockedVariant`, never cleared; a replacement keeps it |
> | Article counts in the Admin list | `issues`' `ArticleCounts` port gets its real implementation (count of a variant's articles) |
>
> — `sad.md §5`, contract with neighbouring features, verbatim · full text: [sad.md](../sad.md)

> **Hard rule:** Writers take the `tx` as a parameter and have no other way to write.
>
> — `sad.md §11`, cross-module transaction risk, abridged · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

| Table | Columns this task writes / reads | Change |
|---|---|---|
| `article` | all columns | written (insert / update kept / delete unmatched) |
| `tag` | `language`, `key`, `name` | find-or-create; `name` never overwritten |
| `article_tag` | `article_id`, `tag_id` | replaced per article |
| `article_address` | `variant_id`, `slug`, `article_id` | rows added, never deleted (SET NULL on article delete) |
| `issue_variant.published_at` | timestamptz | set once if NULL |

— `data-model.md` §Entities, abridged · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface. New in `@/modules/issues/server`:
- `replaceArticleSet(tx: IssueTx, input: { variantId, language, articles: Array<{ keepId: string | null; title; body: Block[]; seoTitle; seoDescription; tags: string[] }> }) → { articleIds: string[]; published: number }` (paper order; ids feed T12's passages).
- `publishedArticlesOf(variantId)` → id, position, title, slug, body, tags (names), seo fields — for re-upload matching.
- `existingTagNames(language, keys)` → map key → first-saved name; `tagSuggestions(language, text)` → ≤ 10 names.
- `ArticleCounts.countPublished` real implementation, wired into `listIssues`.

## Acceptance criteria

### AC-13b — happy path (tagging)

> **Given** the Admin's preview of a Russian variant, where an article carries the rubric label «БРОНХИТ» in the Word file
> **When** the Admin adds tags to the articles
> **Then** the rubric label is already that article's tag — it counts for AC-13 without any action, and the Admin can remove or replace it — typing a tag suggests tags already used on Russian-variant articles, and «Бронхит», «БРОНХИТ» and « бронхит » count as the same tag, shown to the Admin in the spelling it was first saved with; the issue number is never a tag. Tags belong to one language (a Russian-variant tag is never matched with a Ukrainian-variant one) and are never shown to Readers — they only drive «Similar articles»
>
> — `spec.md §5, AC-13b, verbatim` · full text: [spec.md](../spec.md)

### AC-14 — happy path (publish)

> **Given** every article in the preview has at least one tag
> **When** the Admin publishes the variant
> **Then** all its articles become readable, appear in search and in the variant's «More from this issue» lists at the same time, and the Admin sees how many articles were published; if publishing cannot complete, no article of this upload becomes public and the Admin's preview with its corrections and tags is kept to retry within the same Admin session (AC-10)
>
> — `spec.md §5, AC-14, verbatim` · full text: [spec.md](../spec.md)

### AC-15 — domain invariant (one set of articles per variant)

> **Given** the Russian variant of Issue №11 already has 78 published articles
> **When** the Admin uploads a new Word file for the same variant
> **Then** the site warns that publishing will replace those 78 articles, and replaces them only after the Admin confirms at publishing; in the preview each new article is matched to its earlier version (by title and place in the paper) and the Admin can correct the match; a matched article keeps its tags and its search-engine title and description (AC-19) but takes its title and text from the new file, and the preview marks every matched article whose text differs from the published one so the Admin can re-check it (for example that personal details removed earlier have not come back, AC-11); if its title — and so its address — changed, its old address forever leads Readers to the new one; old articles with no match are removed (AC-07); no article of the old upload stays in search
>
> — `spec.md §5, AC-15, verbatim` · full text: [spec.md](../spec.md)

### AC-15b — domain invariant (unique addresses)

> **Given** two articles of one Language variant have the same title (for example two «БРОНХИТ» letters in the same issue)
> **When** the Admin publishes the variant
> **Then** each article gets its own address, and no address ever leads to two articles or silently switches to a different article; an address that was ever published is never given to another article — a removed article's address stays «page not found» (AC-07), a renamed article's old address keeps leading to it, and a later article with the same title gets a different address
>
> — `spec.md §5, AC-15b, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/modules/issues/application/article-ports.ts` — the writer and reader ports and input types.
- [ ] `src/modules/issues/infra/article-set-writer.ts` — in the given `tx`: lock-free steps (the caller holds the variant lock) — negate kept positions; update kept rows; insert new rows; delete unmatched; tags find-or-create + `article_tag` replace; register rows via `slugify` + `withFreeSuffix` over every slug of the variant; set `article.slug`; `published_at` if NULL.
- [ ] `src/modules/issues/infra/article-admin-reads.ts` — `publishedArticlesOf`, `existingTagNames`, `tagSuggestions`, `countPublished`.
- [ ] Wire in `compose.ts` (replace `zeroArticleCounts`) and export from `server.ts`.
- [ ] Integration tests on `createTestDb()` + `seedIssue`.

## Edge cases

| Case | Behaviour |
|---|---|
| Matched article moves from position 5 to 3 | Same id, position 3, no unique-index failure |
| Matched article renamed | New register row → article; old row still → article; `article.slug` = new |
| Unmatched published article | Deleted; its register rows `article_id` NULL; its passages gone (cascade) |
| New title whose slug was used by a removed article | Gets `-2` (or the next free) |
| Two new «БРОНХИТ» in one variant | `bronhit` and `bronhit-2` |
| Tag «бронхит» when ru «Бронхит» exists | Linked to «Бронхит», name unchanged |
| `published_at` already set | Unchanged |
| The caller's function throws after the writer ran | Nothing of it is visible after rollback |

## Definition of Done

- [ ] Integration tests cover every Edge case row
- [ ] The Admin list shows real counts (`listIssues` test with seeded articles)
- [ ] The writer has no code path that opens its own transaction
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
