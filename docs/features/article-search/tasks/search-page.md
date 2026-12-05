---
id: T18
title: "Build the search page (SCR-01) with ArticleCard"
layer: "ui"
deps: ["T10", "T12", "T17"]
blocks: []
acs: ["AC-01", "AC-02", "AC-03", "AC-03b", "AC-04", "AC-05", "AC-18"]
files_hint: ["src/app/[locale]/search/page.tsx", "src/components/article-card.tsx", "messages/uk.json", "messages/ru.json"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T18 — Build the search page (SCR-01) with ArticleCard

## Place in the sequence

- **Blocked by:** T10 — Resolve article addresses and read the article page, its end lists and search cards, T12 — Search by meaning and build passages through the search module, recording the question nowhere, T17 — Add the search link to the header, the configurable Subscribe call, the phone-order offer and search on «page not found» · **Blocks:** nothing — a leaf of the graph · **Wave:** 4.
- **Lane:** shares files with T17 (`messages/uk.json`), T19 (`messages/uk.json`) — serialized with them, not parallel.
- **External prerequisite:** card thumbnails use `coverPath(language, key, 'thumb')`, served by cover-archive's public Cover route (its T12). Build and test with the path; the image shows once that route exists.

## Why (user story)

> **As a** Reader
> **I want** to type a question or a topic in my own words and get the newspaper's articles that are about it
> **So that** I find what the paper wrote on my problem without knowing the exact title or issue
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

> **As a** Reader
> **I want** to be told plainly when the paper has nothing on my question, and where to look instead
> **So that** I don't waste time on articles that only look related
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

This task is what the Reader sees when they ask the paper a question — every outcome of a search as a state of one page.

## Inlined context

> Addresses: `/search` (empty page), `/search?q=…` (Ukrainian version), `/ru/search?q=…` (Russian version). A plain GET form whose question travels in the address (sad.md §4), so every outcome below is a state of one server-rendered page with status 200 that works without JavaScript […]. Rendered per request, `Cache-Control: no-store`, `robots: noindex`; the page title is the constant «Пошук — ЗСЖ» / «Поиск — ЗОЖ» and **never repeats the question** (spec §6.1 search-spam). The search language is the page's locale, never guessed from the question (AC-05). Data: `searchArticles` → `SearchOutcome`, then `cardsFor(articleIds)` → `ArticleCard[]`. **The question stays in the field in every state.**
>
> | State | Trigger / condition |
> |---|---|
> | default | No `q`: h1 «Пошук статей», the empty field with `autofocus` and a hint «Опишіть питання своїми словами, наприклад: як знизити тиск без ліків». No search, nothing is counted |
> | found | `SearchFound`, `fallback: false`: an ordered list of 1 … 10 `ArticleCard`s, closest first; after the list **one** `SubscribeCall` |
> | found — Russian fallback | uk only, `fallback: true`: a `default` `Alert` «Українською нічого не знайдено. Ці статті — російською мовою.»; each card links to its one address on the Russian version (`Link` with `locale="ru"`), carries `lang="ru"`; then the `SubscribeCall` |
> | empty — nothing found | «Нічого не знайдено. Можливо, газета ще не писала про це.», `Button variant="outline"` «До архіву» and the `SubscribeCall`. **No loosely related articles** |
> | validation | the field keeps what was typed, gets `aria-invalid` and, linked by `aria-describedby`, «Питання має містити від 1 до 200 символів тексту». The field has **no** `maxLength` |
> | error — too many searches | a `default` `Alert` «Забагато пошуків. Спробуйте ще раз за хвилину.» under the field. Neutral colour |
> | error — unavailable | a `default` `Alert` «Пошук тимчасово недоступний. Тим часом перегляньте архів номерів.» with «До архіву». No provider message is shown |
>
> — `screens.md` SCR-01, intro + states, abridged · full text: [screens.md](../screens.md)

> **Card:** `ArticleCard` shows the title (`Link`, stretched over the card), the Excerpt as plain text (spec §6.1 — never HTML), the variant's Cover thumbnail (`coverPath(language, key, 'thumb')`, the same intrinsic ratio as `IssueTile`, `alt=""`), and «№11, 2026». The first 3 thumbnails load eagerly, the rest lazily. **Tags are never shown** (AC-13b).
>
> — `screens.md` SCR-01 notes, abridged

> **Hard rule:** the question travels only in the page address and to the embeddings provider; never stored, cached or logged by the app or nginx; search pages `no-store` + `noindex`; the page title never repeats it.
>
> — `sad.md §8`, Privacy of questions, abridged · full text: [sad.md](../sad.md)

The address key comes from `addressKey` (exported by T12 from `@/modules/auth`) over the client address nginx sets — the same header the sign-in action reads.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. Calls `searchArticles({ language: locale, question: q, addressKey })` from `@/modules/search/server` and `cardsFor(hits.map(h => h.articleId))` from `@/modules/issues/server`; the excerpt comes from the hit, the rest from the card.

## Acceptance criteria

### AC-01 — happy path

> **Given** the Ukrainian and the Russian variants of several Issues are published, and a Reader is on the Ukrainian version of the site
> **When** the Reader searches for «як знизити тиск без ліків»
> **Then** the Reader sees at most 10 results, closest first, each showing the article title, the Excerpt that best matches the question, the cover of the article's Language variant, the issue number and year; the results page also shows one Subscribe call
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

### AC-02 — error

> **Given** a Reader is on the search
> **When** the Reader submits an empty query, a query of only spaces or punctuation, or a query longer than 200 characters
> **Then** the site does not search and tells the Reader that the question must contain from 1 to 200 characters of text, keeping what they typed
>
> — `spec.md §5, AC-02, verbatim` · full text: [spec.md](../spec.md)

### AC-03 — error (search unavailable)

> **Given** search is temporarily unavailable (the paid search service fails or the site's monthly search limit is reached, §6)
> **When** a Reader searches
> **Then** the Reader is told that search is temporarily unavailable and is offered the issue archive; every other page of the site keeps working
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

### AC-03b — error (too many searches)

> **Given** a Reader has made 20 searches within the last minute from the same address (one IPv4 address or one IPv6 home-network block, as in admin-login AC-07)
> **When** the Reader searches again
> **Then** the site does not search and asks the Reader to try again in a minute, while other Readers' searches keep working; the site keeps no record of the Reader's queries
>
> — `spec.md §5, AC-03b, verbatim` · full text: [spec.md](../spec.md)

### AC-04 — happy path (nothing matches)

> **Given** no published article matches the question closely enough in the language of the site version the Reader searches on — and, on the Ukrainian version, none in the Russian variants either (AC-05)
> **When** a Reader searches for «ремонт автомобіля»
> **Then** the Reader sees «nothing found» with a link to the issue archive and the Subscribe call, and no loosely related articles are shown
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

### AC-05 — cross-context (language rule)

> **Given** a Reader searches on the Ukrainian version of the site, and no Ukrainian-variant article matches closely enough, but Russian-variant articles do
> **When** the search completes
> **Then** the Reader sees the matching Russian-variant articles under a notice that nothing was found in Ukrainian and these articles are in Russian; a Reader searching on the Russian version of the site only ever gets Russian-variant articles. The language of a search is the language of the site version the Reader searches on, whatever alphabet the question is typed in. Opening one of these Russian-variant articles takes the Reader to its one address on the Russian version of the site (AC-18), shown with the Russian site interface
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

### AC-18 — happy path

> **Given** a published article
> **When** a Reader copies its address, or a search engine visits the site
> **Then** the article has exactly one public address, on the site version of its Language variant's language (Ukrainian-variant articles on the Ukrainian version, Russian-variant articles on the Russian version); the address is readable — the issue's year and number within the year (as in the archive, e.g. «2026-11» for Issue №11 of 2026, «2026-03» for №3 and «2026-07-08» for the double issue №7–8 — the number always two digits — never the month, since two issues may come out in one month; see issue-create) followed by the article title written in Latin letters (transliterated, lower case, words joined by hyphens, cut at a whole word to at most 60 characters), never an internal number — and opens the same article for anyone who follows it, and article pages are open to search engines while search result pages ask search engines not to list them
>
> — `spec.md §5, AC-18, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/app/[locale]/search/page.tsx` — server component; `dynamic` / `no-store`; `generateMetadata` → constant title + `robots: { index: false }`; no `q` → default state, no call; else call and switch on `kind`.
- [ ] `src/components/article-card.tsx` — stretched-link card with thumbnail box of fixed size, Excerpt in «…», `formatIssueLabel`.
- [ ] `messages/uk.json` + `messages/ru.json` — `Search.*` keys, same in both.
- [ ] Component tests per state with a stubbed use case.
- [ ] Owner checks the page by hand at 375 px.

## Edge cases

| Case | Behaviour |
|---|---|
| `/search?q=` (empty) | `invalid_question` state, not the default state |
| A 300-character question | Validation state, the whole text kept in the field |
| `q` with `<script>` | Shown as text in the field only |
| ru card on the uk page | `href` = `/ru/archive/<key>/<slug>`, `lang="ru"` |
| `found` with a card missing from `cardsFor` | That hit is left out |

## Definition of Done

- [ ] Component tests cover every SCR-01 state and every Edge case row
- [ ] Response has `Cache-Control: no-store` and `noindex`; `<title>` is constant
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green; owner's 375 px check done
