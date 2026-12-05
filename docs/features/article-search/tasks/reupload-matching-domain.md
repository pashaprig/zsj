---
id: T8
title: "Match a re-upload's articles to the published ones and count what publishing will replace"
layer: "domain"
deps: ["T7"]
blocks: ["T13"]
acs: ["AC-15"]
files_hint: ["src/modules/ingest/domain/matching.ts", "src/modules/ingest/domain/preview-document.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T8 — Match a re-upload's articles to the published ones and count what publishing will replace

## Place in the sequence

- **Blocked by:** T7 — Model the preview document with its corrections, search-engine prefill and publish rules · **Blocks:** T13 — Upload a Word file into this session's preview and read the preview views · **Wave:** 4.
- **Lane:** shares files with T7 (`src/modules/ingest/domain/preview-document.ts`) — serialized with them, not parallel.

## Why (user story)

> **As an** Admin
> **I want** to upload a corrected Word file for a variant that is already published and replace its articles after confirming
> **So that** fixing a typo doesn't leave duplicates in search or break the links Readers already shared
>
> — `spec.md §4, US-08, verbatim` · full text: [spec.md](../spec.md)

This task makes a corrected Word file replace a published variant without losing its tags, search-engine fields or shared addresses.

## Inlined context

> S->>S: matches each new article to an earlier one, first by the same title, then by place in the paper
> S->>S: a matched article keeps its tags and search-engine fields, takes title and text from the file, marks a changed text and a changed address
> […]
> alt the earlier article is already matched to another new article — S-->>UI: refused, one earlier article per new article
> else valid — S->>S: takes the earlier article's tags and search-engine fields, recomputes the marks, an unmatched earlier article goes to the removal list
> […]
> S->>S: counts replaced articles, removed articles and articles whose address changes
>
> — `sad.md §6`, Flow 7, abridged · full text: [sad.md](../sad.md)

```ts
type PreviewMatch = {
  articleId: string;        // the earlier, published article.id it replaces (keeps tags and seo fields)
  title: string;            // that article's title
  textChanged: boolean;     // re-check personal details (AC-15, AC-11)
  addressChanged: boolean;  // the title, and so the slug, changes; the old address will redirect
};
// CorrectResult … | { ok: false; code: 'conflict'; reason: 'match_taken'; heldBy: PreviewRef }
// PublishCheck ready: { …; replaces: number; removed: number; addressesChanged: number }
```
— `contracts/api-sync-report.md §C`, abridged · full text: [api-sync-report.md](../contracts/api-sync-report.md)

**Breakdown decision for «by title and place»:** pass 1 — same `tagKey`-normalised title (several candidates → the nearest position); pass 2 — still-unmatched new articles take a still-unmatched published article at the same position. `addressChanged` = `slugify(newTitle) ≠ slugify(oldTitle)` (T2).

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes. Reads (passed in by T13): the variant's published articles — `id`, `position`, `title`, `slug`, `body`, tags, `seo_title`, `seo_description`.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-15 — domain invariant (one set of articles per variant)

> **Given** the Russian variant of Issue №11 already has 78 published articles
> **When** the Admin uploads a new Word file for the same variant
> **Then** the site warns that publishing will replace those 78 articles, and replaces them only after the Admin confirms at publishing; in the preview each new article is matched to its earlier version (by title and place in the paper) and the Admin can correct the match; a matched article keeps its tags and its search-engine title and description (AC-19) but takes its title and text from the new file, and the preview marks every matched article whose text differs from the published one so the Admin can re-check it (for example that personal details removed earlier have not come back, AC-11); if its title — and so its address — changed, its old address forever leads Readers to the new one; old articles with no match are removed (AC-07); no article of the old upload stays in search
>
> — `spec.md §5, AC-15, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/modules/ingest/domain/matching.ts` — `matchToPublished(doc, published)` → doc with `match` per article (tags + seo copied from the match), `removed` list; `setMatch(doc, ref, articleId | null)` → doc or `{ conflict: 'match_taken', heldBy }`; `replacementCounts(doc)` → `{ replaces, removed, addressesChanged }`.
- [ ] Extend `PreviewDocument` in `preview-document.ts` with `match` and `removed` (excluded articles never hold a match).
- [ ] Unit tests beside it.

## Edge cases

| Case | Behaviour |
|---|---|
| Two published articles titled «БРОНХИТ» | Each new «БРОНХИТ» takes the nearest-position one |
| New article with no title match and a free published article at its position | Matched by position |
| `setMatch` to an article another new one holds | `match_taken` naming the holder |
| `setMatch(ref, null)` | Article becomes new; its earlier article joins `removed` |
| Text identical, title changed | `textChanged: false`, `addressChanged: true` |
| Excluded new article | Holds no match |

## Definition of Done

- [ ] Unit tests cover every Edge case row and the counts on a 78 → 79 example
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
