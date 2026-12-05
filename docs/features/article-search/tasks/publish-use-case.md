---
id: T15
title: "Publish a variant all-or-nothing under the variant lock, with the publish check"
layer: "app"
deps: ["T9", "T12", "T13"]
blocks: ["T23"]
acs: ["AC-13", "AC-14", "AC-15", "AC-15b", "AC-16", "AC-20"]
files_hint: ["src/modules/ingest/application/publish-variant.ts", "src/modules/ingest/application/check-publish.ts", "src/modules/ingest/server.ts", "src/modules/ingest/infra/compose.ts", "tests/article-search-visibility.int.test.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T15 — Publish a variant all-or-nothing under the variant lock, with the publish check

## Place in the sequence

- **Blocked by:** T9 — Write a variant's article set in the publish transaction and read published articles, tags and counts, T12 — Search by meaning and build passages through the search module, recording the question nowhere, T13 — Upload a Word file into this session's preview and read the preview views · **Blocks:** T23 — Build the publish confirmation (SCR-11) and the publish notices on the list of Issues · **Wave:** 6.
- **Lane:** shares files with T13 (`src/modules/ingest/server.ts`), T14 (`src/modules/ingest/server.ts`) — serialized with them, not parallel.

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

This task makes the whole variant readable and searchable in one step — or changes nothing — and is the only place the three modules meet.

## Inlined context

> `ingest` owns reading the Word file, the split proposal, the preview (ADR-0002) and the publish rules (every article tagged, field limits). At publish it first builds the final article set and computes every passage vector **outside** any transaction, then calls `withLockedVariant(variantId, …)` and, with that one transaction, calls the `issues` writer, the `search` writer and sets `published_at` (first publish only). Any failure rolls the whole transaction back; the preview stays (AC-14).
>
> — `adr/0001`, Decision outcome, verbatim · full text: [adr/0001](../adr/0001-own-articles-in-issues-and-passages-in-search-publish-in-one-transaction.md)

> Ingest reads this session's preview → alt an article without a tag, or a search-engine field out of limits → blocked, names articles and fields · else build passages → alt provider fails → «publishing failed», preview kept to retry · else with the variant row locked → alt the variant no longer exists → «this variant no longer exists», nothing published · else replace the article set, replace passages, mark published if not yet, commit → alt commit fails → everything rolled back, preview kept · else N articles published → Ingest->>DB: deletes the preview
>
> — `sad.md §6`, Flow 2, abridged · full text: [sad.md](../sad.md)

```ts
type PublishCheck =
  | { kind: 'no_preview' } | { kind: 'blocked'; untagged: PreviewRef[]; seo: SeoFieldError[] }
  | { kind: 'ready'; version: string; articles: number; replaces: null }
  | { kind: 'ready'; version: string; articles: number; replaces: number; removed: number; addressesChanged: number };
publishVariant(variantId: string, version: string): Promise<PublishResult | SessionEnded>;
type PublishResult =
  | { ok: true; published: number; issueKey: string }
  | { ok: false; code: 'validation_error'; untagged: PreviewRef[]; seo: SeoFieldError[] }
  | { ok: false; code: 'conflict'; reason: 'preview_changed' }    // OQ-1: preview gone or changed since SCR-11 opened
  | { ok: false; code: 'not_found' } | { ok: false; code: 'internal_error' };
```
— `contracts/api-sync-report.md §C`, abridged · full text: [api-sync-report.md](../contracts/api-sync-report.md)

> **How verify:** integration tests that make the transaction fail after each write step and assert nothing changed for Readers; replacement tests on renamed, matched, unmatched and same-title articles asserting redirect, «page not found» and register uniqueness; a test that searches and lists while a preview exists.
>
> — `sad.md §10`, QG-2, verbatim · full text: [sad.md](../sad.md)

> Publishing a variant (≈80 articles) | ≤ 2 min, without slowing public pages
>
> — `spec.md §6`, NFR row, abridged

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

Writes through T9 (`article`, `tag`, `article_tag`, `article_address`, `issue_variant.published_at`) and T12 (`passage`) in one `IssueTx`; deletes this session's `variant_preview` row after the commit. No schema change.

## API contract

Internal — the use cases behind the SCR-11 page (`checkPublish`) and the `publishVariant` server action (action in T23).

## Acceptance criteria

### AC-13 — domain invariant (every article has a tag)

> **Given** the Admin's preview has articles, and some of them have no tag
> **When** the Admin tries to publish the variant
> **Then** the site blocks publishing, names the articles that still need a tag, and explains that every article must have at least one tag
>
> — `spec.md §5, AC-13, verbatim` · full text: [spec.md](../spec.md)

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

### AC-16 — authorization

> **Given** a Visitor without an Admin session
> **When** they try to upload a Word file, see a preview, or publish or replace a variant
> **Then** the site refuses as for any Admin area action (admin-login AC-05), and nothing changes; articles in an unpublished preview are never visible to Readers — not in search, not on article pages, not in any list
>
> — `spec.md §5, AC-16, verbatim` · full text: [spec.md](../spec.md)

### AC-20 — error (description limits)

> **Given** the Admin edits an article's search-engine title or description
> **When** the title is empty or longer than 70 characters, or the description is empty or longer than 160 characters
> **Then** the site blocks publishing and shows the Admin which article and which field must be from 1 to 70 (title) or 1 to 160 (description) characters
>
> — `spec.md §5, AC-20, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `check-publish.ts` — `checkPublish(sessionId, variantId)` → `PublishCheck` (`checkPublish` rules from T7, `replacementCounts` from T8).
- [ ] `publish-variant.ts` — `publishVariant(sessionId, variantId, version)`: load preview (none / other version → `conflict`); rules → `validation_error`; final article set (non-excluded, paper order, kept ids from matches); `buildPassages` outside any transaction (provider failure → `internal_error`); `withLockedVariant` → `replaceArticleSet(tx)` → `writePassages(tx)`; `NotFoundError` → `not_found`; other failure → `internal_error`; on commit delete the preview; log event with variant, count, duration — no text.
- [ ] Wire in `compose.ts` / `server.ts`.
- [ ] `tests/article-search-visibility.int.test.ts` — a Published variant with articles plus an unpublished variant with only a preview: search, `getArticlePage`, `cardsFor`, lists show nothing of the preview.
- [ ] Failure injection: a writer / passage writer that throws after its writes; a provider fake that throws.
- [ ] Timing: ≈ 80 articles published with the fake embedder well inside 2 min.

## Edge cases

| Case | Behaviour |
|---|---|
| Untagged article / 71-char seo title | `validation_error` naming them; nothing written |
| Version stale (double click, other tab) | `conflict preview_changed` |
| Provider fails while building passages | `internal_error`; no lock taken; preview kept |
| Passage writer throws inside the transaction | Rollback: Readers see the old state; preview kept |
| Variant deleted before the lock | `not_found`; nothing published |
| Replacement 78 → 79 with renames and 3 removed | Old addresses redirect, removed give not_found, no old passage in search |
| Re-publish of a Published variant | `published_at` unchanged |

## Definition of Done

- [ ] Integration tests cover every Edge case row and the visibility test passes
- [ ] The monthly search count is unchanged by publishing
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
