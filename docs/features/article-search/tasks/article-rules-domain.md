---
id: T2
title: "Add slug, tag key, article body and reading-order rules to issues/domain"
layer: "domain"
deps: []
blocks: ["T7", "T9", "T10"]
acs: ["AC-08", "AC-09", "AC-13b", "AC-15b", "AC-18"]
files_hint: ["src/modules/issues/domain/slug.ts", "src/modules/issues/domain/tag-key.ts", "src/modules/issues/domain/article-body.ts", "src/modules/issues/domain/reading-order.ts", "src/modules/issues/index.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T2 — Add slug, tag key, article body and reading-order rules to issues/domain

## Place in the sequence

- **Blocked by:** nothing — starts at once · **Blocks:** T7 — Model the preview document with its corrections, search-engine prefill and publish rules, T9 — Write a variant's article set in the publish transaction and read published articles, tags and counts, T10 — Resolve article addresses and read the article page, its end lists and search cards · **Wave:** 1.
- **Lane:** shares files with T10 (`src/modules/issues/index.ts`) — serialized with them, not parallel.

## Why (user story)

> **As a** Reader
> **I want** each article to have a stable, readable address that I can share and that search engines can show
> **So that** I and others can come back to the article later or arrive at it straight from a search engine
>
> — `spec.md §4, US-09, verbatim` · full text: [spec.md](../spec.md)

> **As a** Reader
> **I want** to see, under an article, the other articles of the same issue and similar articles from other issues, and an invitation to subscribe
> **So that** I discover more of the paper and can subscribe to the print edition when I want more
>
> — `spec.md §4, US-05, verbatim` · full text: [spec.md](../spec.md)

This task holds the pure rules the writer (T9), the reads (T10) and the preview (T7, T8) all share, so an address, a tag match and a list order are computed in exactly one place.

## Inlined context

> **Slug (`issues/domain`).** The article title transliterated by the rules of the variant's language (Ukrainian by the national transliteration table, Russian by a fixed table), lower case, words joined by hyphens, cut at a whole word to at most 60 characters. A slug already in the variant's register — current, renamed or removed — gets the next free `-2`, `-3`, … suffix.
>
> — `adr/0006`, Decision outcome «Slug», verbatim · full text: [adr/0006](../adr/0006-keep-every-published-article-address-in-a-register-that-outlives-its-article.md)

> `key` — The match key: lower case, trimmed, inner spaces collapsed (`issues/domain` tag key). «Бронхит», «БРОНХИТ» and « бронхит » all give `бронхит`.
> `name` — The spelling the tag was **first** saved with. A later spelling never overwrites it (AC-13b).
> `body` — The article text as an ordered array of blocks `{ "kind": "paragraph" | "subheading", "text": "…" }` (AC-06, sad.md §8 «Rendering untrusted text»). It is rendered as React text, never as HTML. The shape is validated in `issues/domain`.
>
> — `data-model.md` §Entities, `tag` and `article` notes, abridged · full text: [data-model.md](../data-model.md)

> ├── domain/            slug (per-language transliteration, ≤ 60 at a whole word, suffix); tag key (case and spaces
> │                      ignored, first spelling kept); article body blocks (paragraph | sub-heading); «More from this
> │                      issue» order (following, wrapping) and «Similar articles» order (shared tags, then newer issue)
>
> — `sad.md §5`, `src/modules/issues/` decomposition, verbatim · full text: [sad.md](../sad.md)

> S->>S: orders every other article from the one after this, wrapping to the variant's start, never the article itself
> […]
> S->>S: orders by most shared tags, then newer issue, keeps 5
>
> — `sad.md §6`, Flow 4 steps, abridged · full text: [sad.md](../sad.md)

> **Example anchor:** the Russian article address «2026-11/bronhit» (`sad.md §6`, Flow 3) — so the Russian table maps «Бронхит» to `bronhit`.

> **Hard rule:** `domain/` — pure types and rules: no I/O, no `next/*`, no Drizzle.
>
> — `CLAUDE.md` §Code layout, verbatim · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. New pure exports from the isomorphic `@/modules/issues` (`src/modules/issues/index.ts`): `slugify`, `withFreeSuffix`, `tagKey`, `type Block`, `parseBody`, `moreFromIssue`, `rankSimilar`.

## Acceptance criteria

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

### AC-13b — happy path (tagging)

> **Given** the Admin's preview of a Russian variant, where an article carries the rubric label «БРОНХИТ» in the Word file
> **When** the Admin adds tags to the articles
> **Then** the rubric label is already that article's tag — it counts for AC-13 without any action, and the Admin can remove or replace it — typing a tag suggests tags already used on Russian-variant articles, and «Бронхит», «БРОНХИТ» and « бронхит » count as the same tag, shown to the Admin in the spelling it was first saved with; the issue number is never a tag. Tags belong to one language (a Russian-variant tag is never matched with a Ukrainian-variant one) and are never shown to Readers — they only drive «Similar articles»
>
> — `spec.md §5, AC-13b, verbatim` · full text: [spec.md](../spec.md)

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

- [ ] `src/modules/issues/domain/slug.ts` — `slugify(title, language)`: Ukrainian by the national table (Cabinet of Ministers resolution No. 55, 2010), Russian by one fixed table pinned in tests; lower case; any run of non-letters/digits → one hyphen; cut at a whole word to ≤ 60. `withFreeSuffix(base, taken: ReadonlySet<string>)` → `base`, else `base-2`, `base-3`, … (the suffixed result also ≤ 60).
- [ ] `src/modules/issues/domain/tag-key.ts` — `tagKey(name)`: lower case, trim, collapse inner whitespace.
- [ ] `src/modules/issues/domain/article-body.ts` — `type Block`; `parseBody(value: unknown): Block[]` (array of `{kind, text}`, kind in the two values, non-empty text, else `ValidationError`); `bodyLength(blocks)` (characters of text, for the preview's length).
- [ ] `src/modules/issues/domain/reading-order.ts` — `moreFromIssue(positionsInPaperOrder, currentPosition)` → every other article starting after the current, wrapping, never itself; `rankSimilar(candidates: {sharedTags, year, numberHigh}[], limit = 5)` → most shared tags, then newer issue.
- [ ] Export the above from `src/modules/issues/index.ts`; unit tests beside each file.

## Edge cases

| Case | Behaviour |
|---|---|
| Title over 60 characters after transliteration | Cut at the last whole word that fits; no trailing hyphen |
| One word longer than 60 | Cut at 60 characters (no whole word fits) — breakdown decision, pin in a test |
| Title that transliterates to nothing (only digits are kept, punctuation dropped) | Base `article` — breakdown decision, pin in a test |
| Base slug already taken (current, renamed or removed) | `-2`, then `-3`, … — the first free one |
| «Бронхит», «БРОНХИТ», « бронхит » | One key `бронхит` |
| Variant with one article | `moreFromIssue` → empty |
| Current article is the last one | The list continues from position 1 |
| Two similar candidates with the same shared-tag count | The newer issue (year, then higher number) first |

## Definition of Done

- [ ] Unit tests cover every Edge case row and the «Бронхит» → `bronhit` anchor
- [ ] `src/modules/issues/domain/` imports no `next/*`, Drizzle, `fs`
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
