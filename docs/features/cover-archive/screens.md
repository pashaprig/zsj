---
status: draft            # draft | approved
feature_size: "S"
tool: "code"
updated_at: "2026-11-28"
---

# Screens — cover-archive

> The canonical **screen manifest** — every screen in every state — produced by `screens` (between
> `api` and `tasks`) and read by `tasks` (each `ui` task cites SCR ids + states), `implement`
> (builds the screen to the declared states) and `review` (the built screen must match this).
> Downstream stages reference **only this manifest** — never the raw Figma / `.pen` file.

## Source

- **Tool:** code — `docs/design-system.md` does not exist yet (the owner builds the design canon last, for all features together), so the run uses `code` mode by default, not as a degradation. The design canon must later confirm or restyle these wireframes.
- **File:** inline wireframes below (mobile-first, drawn at 360 px; wider layouts noted per screen).
- **Component inventory used:** in the absence of the canon, the inventory is what the repo has today — `src/components/ui/button.tsx` (`Button`, variants `default` / `secondary` / `outline` / `ghost` / `link`, sizes `sm` / `default` / `lg`, `asChild`), `src/components/site-header.tsx` (`SiteHeader`), `src/components/language-switcher.tsx` (`LanguageSwitcher`), `Link` from `@/i18n/navigation`, and the tokens in `src/app/globals.css`.
- **State sources:** spec §5 ACs, sad.md §6 flows 1–6 (`alt` / `else` branches), ADR-0001 (per-request server rendering — no client loading states), ADR-0003 (language switch through the year hint). No `contracts/` — the feature has no API surface (`target_surfaces: [web-frontend]`); the Cover route's 404 is covered by sad.md §6 Flow 5.

## Screens

### SCR-01 — Archive year page

Addresses: `/archive` (newest year, or the empty archive), `/archive/2026` (year page), `/archive?year=2026` (year hint from the language switch); Russian under `/ru`. Every element shows only Published variants of the page's language (AC-07, AC-08).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | The language has Published variants and the address names a year that has one, or is the archive root (→ newest year). Heading with the year; YearSwitcher listing only the years with a Published variant of this language, newest first, the shown year marked (`aria-current`); IssueTiles of that year newest first, a double issue sorted by its higher number («№10, 2026», «№9, 2026», «№7–8, 2026»); one SubscribeCall after the tiles. AC-01, AC-02, AC-08; sad.md §6 Flow 3 «ru has Published variants», Flow 4 «the year has Published ru variants» | `SiteHeader`, `YearSwitcher` (NEW), `IssueTile` (NEW) × N, `SubscribeCall` (NEW), `Link` | wireframe «SCR-01 default» below |
| empty | No Published variant in this language at all, on the archive root (with or without a year hint). Heading without a year, «issues will appear here soon», SubscribeCall; no YearSwitcher, no tiles. AC-04; Flow 3 «nothing Published in ru», Flow 2 «nothing Published in uk» | `SiteHeader`, `SubscribeCall` (NEW) | wireframe «SCR-01 empty» below |
| error | A year address with nothing to show: an empty year (2023), a year only an unpublished or other-language variant would fill, a year outside the paper (1990, 3000), or not a year (a word, markup). Nothing renders on this screen: the page raises `NotFoundError` → `notFound()` → **SCR-03**. Nothing from the address is echoed. AC-03, AC-07, AC-08; Flow 4 «not a year» and «no Published ru variant in that year» | — (SCR-03) | SCR-03 wireframe |
| redirect | The archive root with a year hint `?year=YYYY` (from the language switch on SCR-01, SCR-02 or SCR-04): redirects to `/archive/YYYY` when that year has a Published variant in this language, otherwise to the newest year; renders the **empty** state when the language has nothing Published. No UI of its own. AC-09; Flow 2; ADR-0003 | — | — (no UI) |
| loading | N/A: rendered on the server per request (ADR-0001), no client-side data fetching — the browser keeps the previous page until the HTML arrives. Cover thumbnails reserve their box (`width` / `height` set), so the grid does not jump while pictures load | — | — |

```text
SCR-01 default — 360 px (2 tiles per row; 3 at ≥640 px, 4 at ≥768 px)
+------------------------------------+
| ЗСЖ  Реклама Передплата   [UA] RU  |  SiteHeader (LanguageSwitcher → year hint)
+------------------------------------+
| Архів номерів · 2026               |  h1
|                                    |
| [2026] 2025 2024 2023 2022 2021    |  YearSwitcher: plain links, wrap to
|  2020 2019 …                       |  more lines; shown year marked
|                                    |
| +-------------+  +-------------+   |
| |  cover      |  |  cover      |   |  IssueTile = one link:
| |  thumb      |  |  thumb      |   |  thumbnail <img> + caption
| +-------------+  +-------------+   |  first row eager, rest lazy
|  №10, 2026        №9, 2026         |
| +-------------+                    |
| |  cover      |                    |
| +-------------+                    |
|  №7–8, 2026                        |
|                                    |
| [ Оформити передплату ]            |  SubscribeCall (one per page)
+------------------------------------+
```

```text
SCR-01 empty — 360 px (AC-04)
+------------------------------------+
| ЗСЖ  Реклама Передплата   [UA] RU  |
+------------------------------------+
| Архів номерів                      |  h1, no year
| Номери з'являться тут незабаром.   |  muted text
|                                    |
| [ Оформити передплату ]            |  SubscribeCall
+------------------------------------+
```

Notes:
- **Tile:** the whole tile is one link to the Issue page (SCR-02); the thumbnail's `alt` is the caption («№7–8, 2026»); the caption comes from the shared domain formatter (issue-create AC-07). Plain `<img>` with `width` / `height`, no Next.js image optimizer (sad.md §8 Images).
- **Page weight:** the first row of tiles loads eagerly, the rest with `loading="lazy"` (spec §6, ≤ 1.6 MB for 24 issues).
- **Non-visual (AC-11):** the page is indexable; its metadata names the counterpart year page in the other language only when that language has a Published variant in the same year (sad.md §8 Search engines).
- **Known layout cost:** the Russian archive spans ~25 years (2002–2026), so at 360 px the YearSwitcher wraps to 4–5 lines above the tiles; accepted for now — the design canon may regroup it.

### SCR-02 — Issue page

Addresses: `/archive/2026-11`, `/archive/2026-03`, `/archive/2026-07-08` (double issue); Russian under `/ru`. Only a Published variant of the page's language opens (AC-06, AC-07).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | The key parses strictly and matches a Published variant of this language. «← Archive 2026» back link (to the archive at the issue's year); heading «№11, 2026»; full Cover; the number of articles (plural forms per locale); an ordered list of all article titles in the paper's order, each a link to its article page (SCR-04); «← №10, 2026» and «№12, 2026 →» links to the nearest Published variants of this language, crossing year boundaries; one SubscribeCall. AC-05, AC-08; sad.md §6 Flow 1 «Published» | `SiteHeader`, `Button` (`variant="link"`, `asChild`) + `Link` for «back», `Button` (`variant="outline"`, `asChild`) + `Link` for previous / next, `Link` per title in an `<ol>`, `SubscribeCall` (NEW) | wireframe «SCR-02 default» below |
| no-previous / no-next | The variant is the earliest or the latest Published variant of this language (unpublished variants are skipped, so a later unpublished one does not count). The missing link is simply absent — no disabled button, no placeholder; the other one keeps its place. AC-05, AC-07 | same as default, minus the absent link | wireframe «SCR-02 no-next» below |
| error | The key is malformed (a number without two digits, non-consecutive numbers, text), names one half of a double issue («2026-07» for №7–8), was never created, or names an unpublished variant. Nothing renders on this screen: `NotFoundError` → `notFound()` → **SCR-03**, identical for every case; never a different Issue. AC-06, AC-07; Flow 1 «key malformed…» and «no Published ru variant for this key» | — (SCR-03) | SCR-03 wireframe |
| empty | N/A: a Published variant always has its articles readable (spec §3 — an Issue without published articles is not shown), so the title list is never empty | — | — |
| loading | N/A: rendered on the server per request (ADR-0001); the full Cover reserves its box (`width` / `height` set) and loads eagerly | — | — |

```text
SCR-02 default — 360 px
+------------------------------------+
| ЗСЖ  Реклама Передплата   [UA] RU  |  SiteHeader (LanguageSwitcher → other
+------------------------------------+  language's archive with year hint 2026)
| ← Архів 2026                       |  Button link → /archive/2026
| №11, 2026                          |  h1
| +--------------------------------+ |
| |                                | |
| |         full Cover             | |  <img> width/height, eager (≤ 300 KB)
| |                                | |
| +--------------------------------+ |
| 78 статей                          |  ICU plural (uk / ru)
|  1. Заголовок першої статті        |  <ol>, each title a Link → SCR-04
|  2. Заголовок другої статті        |
|  …                                 |
| 78. Заголовок останньої статті     |
|                                    |
| [← №10, 2026]     [№12, 2026 →]    |  Button outline + Link
|                                    |
| [ Оформити передплату ]            |  SubscribeCall
+------------------------------------+

≥ 768 px: the Cover in a left column (~1/3 width); back link, heading,
count, list, previous / next and SubscribeCall in the right column.
```

```text
SCR-02 no-next — the latest Published variant of this language
| [← №12, 2026]                      |  next link absent, nothing in its place
```

Notes:
- **Previous / next labels** name the neighbour («№10, 2026»), so a year crossing reads naturally («№24, 2025»).
- **Article links before step 5:** article pages arrive with article-search (roadmap step 5), so at step 4 a title leads to a «page not found». Expected — the site goes live together with search (roadmap, Decisions so far).
- **Non-visual (AC-08, AC-11):** metadata title carries the paper's name and «№11, 2026» in the variant's language; the Open Graph image is the absolute full Cover address; the page is indexable and declares **no** other-language counterpart.

### SCR-03 — «Page not found» page

`src/app/[locale]/not-found.tsx` — **owned by article-search** (its AC-07); cover-archive builds the minimal step-4 version because the archive needs it now (sad.md §1 override). The same page answers every wrong archive address — bad year, bad issue key, unpublished variant — with nothing from the address shown back (AC-07, spec §6.1 injection).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default (step 4) | `notFound()` from SCR-01 (error) or SCR-02 (error). HTTP 404 in the site's language: heading «page not found», one muted sentence, a link to the archive (`/archive` → newest year, or the empty archive). AC-03, AC-06, AC-07; sad.md §6 Flow 1, Flow 4 not-found branches; Flow 4 note — step 4 offers the archive link only | `SiteHeader`, `Button` (`asChild`) + `Link` | wireframe «SCR-03 default» below |
| default + search (step 5) | Same page after article-search completes it: a second link to the search page (SCR-06). **Built by article-search, not by this feature** (sad.md §1 override, §11) | `Button` (`variant="outline"`, `asChild`) + `Link` — added by article-search | wireframe «SCR-03 default» below (step-5 line) |
| error / empty / loading | N/A: this screen *is* the error state of SCR-01 and SCR-02; it reads no data, so it has nothing to be empty of and nothing to load | — | — |

```text
SCR-03 default — 360 px
+------------------------------------+
| ЗСЖ  Реклама Передплата   [UA] RU  |  SiteHeader
+------------------------------------+
| Сторінку не знайдено               |  h1
| Такої сторінки немає. Перегляньте  |  muted text (no part of the address)
| архів номерів.                     |
|                                    |
| [ До архіву ]                      |  Button + Link → /archive
+------------------------------------+
HTTP 404

step 5 — article-search adds:
| [ До архіву ]  [ Пошук ]           |
```

### SCR-04 — Article page

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| all states | N/A: **owned by article-search** (its AC-06, AC-18; roadmap step 5) — this feature neither builds nor changes any of its states. It is only the destination of the article titles on SCR-02, and a start of the language switch: the header `LanguageSwitcher` (changed by this feature — see «Changed components» below) maps an article address to the other language's archive with a year hint, never to the same article in the other language (AC-09, ADR-0003). Checked at roadmap step 5 | — | — |

### SCR-05 — Subscription destination

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| all states | N/A: the existing «Subscription» info page `src/app/[locale]/subscription/page.tsx`, unchanged by this feature. `SubscribeCall` on SCR-01 and SCR-02 leads here through `Link` (locale-aware) until the Admin can name the external subscription address (article-search §8) | — | — |

Note: the Ukrposhta link on that page is still a placeholder (`Subscription.serviceUrls.ukrposhta` = `https://example.com/subscribe-placeholder` in `messages/*.json`) — not a state of this feature, but it must be replaced before launch (roadmap step 6).

### SCR-06 — Search page

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| all states | N/A: **owned by article-search** (roadmap step 5) — reached only from the search link that article-search itself adds to SCR-03; this feature builds and changes nothing of it | — | — |

## New components

| Component | Why no existing primitive fits | Registered in design-system |
|---|---|---|
| `IssueTile` | The inventory has only `Button`; a tile is one link wrapping a fixed-size Cover thumbnail and its «№7–8, 2026» caption, and it is reused by search results (step 5) and the home page (step 7) — so it must exist once, not as page-local markup (sad.md §5, §8 Shared UI) | pending — `docs/design-system.md` does not exist yet |
| `YearSwitcher` | No list-of-links primitive exists; a shadcn `Tabs` or `Select` would need a client component and hide years from search engines, while plain server-rendered links work without JavaScript and keep every year crawlable (sad.md §5) | pending — `docs/design-system.md` does not exist yet |
| `SubscribeCall` | `Button` + `Link` alone would repeat the call's text and destination on every page; one component holds the call so its destination can switch from the «Subscription» page to the Admin's external address in one place (sad.md §8 Shared UI, article-search §8); used on SCR-01 and SCR-02 | pending — `docs/design-system.md` does not exist yet |

**Changed components** (existing, behaviour changed by this feature — no new primitive):

| Component | Change | Screens |
|---|---|---|
| `LanguageSwitcher` (`src/components/language-switcher.tsx`) | Today it keeps the page path. It gains a pure mapping (ADR-0003): an Issue, article or archive year address becomes `<other language>/archive?year=YYYY`; every other address keeps its path. Rendering (UA / RU links, current marked) is unchanged | SCR-01, SCR-02, SCR-04 (step 5) |
