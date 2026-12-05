---
id: T17
title: "Add the search link to the header, the configurable Subscribe call, the phone-order offer and search on «page not found»"
layer: "ui"
deps: ["T4"]
blocks: ["T18", "T19"]
acs: ["AC-06", "AC-07"]
files_hint: ["src/components/site-header.tsx", "src/components/subscribe-call.tsx", "src/components/phone-order-call.tsx", "src/app/[locale]/not-found.tsx", "messages/uk.json", "messages/ru.json"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T17 — Add the search link to the header, the configurable Subscribe call, the phone-order offer and search on «page not found»

## Place in the sequence

- **Blocked by:** T4 — Add the OpenAI Embedder adapter and the feature's configuration values to env · **Blocks:** T18 — Build the search page (SCR-01) with ArticleCard, T19 — Build the article page (SCR-02) with ArticleLinkList and its search-engine metadata · **Wave:** 2.
- **Lane:** shares files with T18 (`messages/uk.json`), T19 (`messages/uk.json`) — serialized with them, not parallel.

## Why (user story)

> **As a** Reader
> **I want** to open a search result and read the whole article with the issue it came from and its cover
> **So that** I get the full answer and see which issue of the newspaper it belongs to
>
> — `spec.md §4, US-04, verbatim` · full text: [spec.md](../spec.md)

This task adds the small shared pieces the search page and the article page are built from — the way into search, the Subscribe call that will lead to Ukrposhta, the phone offer and the completed «page not found».

## Inlined context

> | `SiteHeader` (`src/components/site-header.tsx`) | Gains «Пошук» / «Поиск» as the first navigation link → the search page of the current locale (owner decision of this run: a link, not a field in the header) | every public page; SCR-01, SCR-02, SCR-03 |
> | `SubscribeCall` (`src/components/subscribe-call.tsx`) | Reads `SUBSCRIPTION_URL` through `getEnv()`: set → an external link; empty → `Link` to the «Subscription» page as today (spec §8, sad.md §7) | SCR-01, SCR-02 (and cover-archive's pages) |
> | «Page not found» (`src/app/[locale]/not-found.tsx`) | Adds the «Пошук» button beside «До архіву» (new key `NotFound.toSearch` in both message files) | SCR-03 |
>
> — `screens.md` §Changed components, verbatim · full text: [screens.md](../screens.md)

> | `PhoneOrderCall` (`src/components/`) | The «order the whole issue by phone» offer: reads `ORDER_PHONE` through `getEnv()` and renders a `tel:` button, or nothing when it is empty (AC-06, spec §8). sad.md §8 asks for one component per configured call, as `SubscribeCall` (SCR-02) |
>
> — `screens.md` §New components, verbatim

> SCR-03 default: HTTP 404, `noindex`, in the site's language: h1 «Сторінку не знайдено», one muted sentence «Такої сторінки немає. Пошукайте статтю або перегляньте архів номерів.», `Button` «Пошук» (→ SCR-01, empty) and `Button` `variant="outline"` «До архіву» (→ SCR-04). Nothing from the address is shown back.
>
> — `screens.md` SCR-03, default row, abridged

> SCR-05: set → an external link to the Ukrposhta subscription page (`<a>` with `rel="noopener"`); empty → `Link` to the «Subscription» page as today. · SCR-02 wireframe: «Замовте весь номер за телефоном:» + `Button outline asChild <a href="tel:…">`.
>
> — `screens.md` SCR-05 and SCR-02, abridged

> **Hard rule:** UI strings only in `messages/uk.json` + `messages/ru.json` (same keys — the smoke test checks). Use `Link` from `@/i18n/navigation` for public links — never hand-prefix a locale.
>
> — `CLAUDE.md` §Conventions, i18n, abridged · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. Reads `SUBSCRIPTION_URL` and `ORDER_PHONE` through `getEnv()` (T4), so `SubscribeCall` and `PhoneOrderCall` are server components.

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

## Checklist

- [ ] `src/components/site-header.tsx` — «Пошук» / «Поиск» first in the navigation, `Link href="/search"`.
- [ ] `src/components/subscribe-call.tsx` — server component; `SUBSCRIPTION_URL` → `<a href rel="noopener">` inside `Button asChild`; else the current `Link`.
- [ ] `src/components/phone-order-call.tsx` — text + `Button variant="outline" asChild` with `<a href="tel:…">`; `null` when `ORDER_PHONE` is empty.
- [ ] `src/app/[locale]/not-found.tsx` — add the search button; extend `not-found.test.ts`.
- [ ] `messages/uk.json` + `messages/ru.json` — `Nav.search`, `NotFound.toSearch`, `PhoneOrder.*` (same keys in both).
- [ ] Component tests with `tests/helpers/render.tsx`.

## Edge cases

| Case | Behaviour |
|---|---|
| `SUBSCRIPTION_URL` set | External link with `rel="noopener"` |
| `SUBSCRIPTION_URL` empty | `Link` to `/subscription` (`/ru/subscription` on ru) |
| `ORDER_PHONE` empty | `PhoneOrderCall` renders nothing, no placeholder |
| Header on the Russian version | «Поиск» → `/ru/search` |
| «Page not found» for `/archive/2026-11/<script>` | Nothing from the address shown |

## Definition of Done

- [ ] Component tests cover every Edge case row
- [ ] The message-key smoke test passes (same keys in both files)
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
