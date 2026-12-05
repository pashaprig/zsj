---
id: T19
title: "Build the article page (SCR-02) with ArticleLinkList and its search-engine metadata"
layer: "ui"
deps: ["T10", "T17"]
blocks: []
acs: ["AC-05", "AC-06", "AC-07", "AC-08", "AC-09", "AC-18", "AC-19"]
files_hint: ["src/app/[locale]/archive/[key]/[slug]/page.tsx", "src/components/article-link-list.tsx", "messages/uk.json", "messages/ru.json"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T19 — Build the article page (SCR-02) with ArticleLinkList and its search-engine metadata

## Place in the sequence

- **Blocked by:** T10 — Resolve article addresses and read the article page, its end lists and search cards, T17 — Add the search link to the header, the configurable Subscribe call, the phone-order offer and search on «page not found» · **Blocks:** nothing — a leaf of the graph · **Wave:** 3.
- **Lane:** shares files with T17 (`messages/uk.json`), T18 (`messages/uk.json`) — serialized with them, not parallel.
- **External prerequisites:** the full Cover as `og:image` needs cover-archive's public Cover route (its T12) and `SITE_URL` / `metadataBase` (its T7). Build with them stubbed in tests; the absolute image address works once they land.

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

This task is the page a Reader lands on from a search card, a shared link or a search engine — the full answer, and the paths to read more of the paper.

## Inlined context

> Addresses: `/archive/<key>/<slug>` for a Ukrainian-variant article, `/ru/archive/<key>/<slug>` for a Russian-variant one […] (AC-18, ADR-0006). Rendered per request without a page cache; **indexable**, canonical = this address, no other-language counterpart; metadata from `generateMetadata`: `<title>` and `og:title` = the search-engine title, `description` and `og:description` = the search-engine description, `og:image` = the variant's **full** Cover at its absolute address (AC-19, sad.md flow 8). Data: `getArticlePage` → `ArticlePageResult`. The interface is the page's locale, so a Russian-variant article always shows the Russian interface (AC-05).
>
> | State | Trigger / condition |
> |---|---|
> | default | `{ kind: 'page' }`: at the top the Cover thumbnail beside «№11, 2026» (plain text, **not a link**); h1 the article title; the text as blocks — `paragraph` → `<p>`, `subheading` → `<h2>` — rendered as React text, never HTML |
> | end block, both lists | `SubscribeCall` and `PhoneOrderCall`. Then «Ще з цього номера»: the first 10 of `more`; when over 10, a native `<details>` «Показати всі (77)» holds the rest. Then «Схожі статті»: up to 5 of `similar`, each with its «№9, 2026» |
> | «show all» expanded | the rest of `more` appears in place, same order, no new request, works without JavaScript; the summary turns into «Згорнути» |
> | empty list | that list **and its heading** are left out; the calls still show |
> | no phone configured | `PhoneOrderCall` renders nothing |
> | redirect | `{ kind: 'moved', slug }`: `permanentRedirect()` (308) to the current address |
> | error | `{ kind: 'not_found' }`: `notFound()` → SCR-03 (404), identical for every case, never another article |
>
> — `screens.md` SCR-02, intro + states, abridged · full text: [screens.md](../screens.md)

> | `ArticleLinkList` (`src/components/`) | A heading plus a list of article titles linking to their pages, each with an optional muted «№9, 2026», the first N visible and the rest in a native `<details>` («Показати всі (77)»). Used twice per article page […] and left out when empty |
>
> — `screens.md` §New components, verbatim

> **Hard rule:** Article text is stored as blocks (paragraph or sub-heading) and rendered as React text, never as HTML; titles, Excerpts, tags and questions likewise; nothing from a file or a question runs in a browser (spec §6.1). **Tags are never shown** (AC-13b).
>
> — `sad.md §8`, Rendering untrusted text, verbatim + `screens.md` SCR-02 notes

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. Calls `getArticlePage({ language: locale, key, slug })` from `@/modules/issues/server` (T10) in both the page and `generateMetadata` (React `cache` to read once).

## Acceptance criteria

### AC-05 — cross-context (language rule)

> **Given** a Reader searches on the Ukrainian version of the site, and no Ukrainian-variant article matches closely enough, but Russian-variant articles do
> **When** the search completes
> **Then** the Reader sees the matching Russian-variant articles under a notice that nothing was found in Ukrainian and these articles are in Russian; a Reader searching on the Russian version of the site only ever gets Russian-variant articles. The language of a search is the language of the site version the Reader searches on, whatever alphabet the question is typed in. Opening one of these Russian-variant articles takes the Reader to its one address on the Russian version of the site (AC-18), shown with the Russian site interface
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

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

### AC-18 — happy path

> **Given** a published article
> **When** a Reader copies its address, or a search engine visits the site
> **Then** the article has exactly one public address, on the site version of its Language variant's language (Ukrainian-variant articles on the Ukrainian version, Russian-variant articles on the Russian version); the address is readable — the issue's year and number within the year (as in the archive, e.g. «2026-11» for Issue №11 of 2026, «2026-03» for №3 and «2026-07-08» for the double issue №7–8 — the number always two digits — never the month, since two issues may come out in one month; see issue-create) followed by the article title written in Latin letters (transliterated, lower case, words joined by hyphens, cut at a whole word to at most 60 characters), never an internal number — and opens the same article for anyone who follows it, and article pages are open to search engines while search result pages ask search engines not to list them
>
> — `spec.md §5, AC-18, verbatim` · full text: [spec.md](../spec.md)

### AC-19 — happy path (search-engine description)

> **Given** the Admin's preview of a Language variant
> **When** the Admin opens an article in the preview
> **Then** the article already has a search-engine title (from its title and the paper's name) and a description (from its first sentences), both prefilled within the limits of AC-20 — cut at a whole word, and for the title the paper's name is dropped first — so the site's own prefill never blocks publishing; the Admin can edit both, and once published they are what search engines and link previews show for the article page; a link preview also shows the cover of the article's Language variant
>
> — `spec.md §5, AC-19, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/app/[locale]/archive/[key]/[slug]/page.tsx` — server component; switch on `kind`; `generateMetadata` (title, description, `openGraph.images` = full Cover via `coverPath`, `alternates.canonical`, no `languages`).
- [ ] `src/components/article-link-list.tsx` — heading + list, first N, native `<details>` for the rest; returns `null` when empty.
- [ ] `messages/uk.json` + `messages/ru.json` — `Article.*` keys.
- [ ] Component tests with a stubbed `getArticlePage`; owner checks at 375 px.

## Edge cases

| Case | Behaviour |
|---|---|
| `more` has 10 or fewer | No `<details>` |
| `more` empty (one-article variant) and `similar` empty | Only the two calls after the text |
| A sub-heading block | `<h2>` with its text, nothing else parsed |
| Text containing `<b>` | Shown literally |
| `moved` | 308 to `/ru/archive/<key>/<current>` on ru |

## Definition of Done

- [ ] Component and metadata tests cover every SCR-02 state and every Edge case row
- [ ] The page sends no `hreflang` alternates and no page cache
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green; owner's 375 px check done
