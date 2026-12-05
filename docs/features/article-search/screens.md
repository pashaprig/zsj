---
status: draft            # draft | approved
feature_size: "L"
tool: "code"
updated_at: "2026-12-05"
---

# Screens — article-search

> The canonical **screen manifest** — every screen in every state — produced by `screens` (between
> `api` and `tasks`) and read by `tasks` (each `ui` task cites SCR ids + states), `implement`
> (builds the screen to the declared states) and `review` (the built screen must match this).
> Downstream stages reference **only this manifest** — never the raw Figma / `.pen` file.

## Source

- **Tool:** code. `docs/design-system.md` does not exist yet because the owner builds the design canon last, for all features together. This run therefore uses `code` mode by default, not as a fallback. The design canon must later confirm or restyle these wireframes.
- **File:** inline wireframes below, **mobile-first at 375 px** (ux-flows Platform decisions; the owner's posture for every layout, the Admin area included). Wider layouts are noted per screen. Public pages keep the `[locale]` shell (`max-w-5xl`), the Admin pages keep the Admin shell (`src/app/admin/layout.tsx`).
- **Component inventory used:** the canon does not exist yet, so the inventory is what the repo has today:
  - `src/components/ui/`: `Button` (variants `default` / `secondary` / `outline` / `ghost` / `link`, sizes `sm` / `default` / `lg`, `asChild`), `Input`, `Label`, `Alert` (variants `default` / `destructive`).
  - `src/components/`: `SiteHeader`, `LanguageSwitcher`, `SubscribeCall`, `IssueTile`, `YearSwitcher`; `Link` from `@/i18n/navigation`.
  - `src/app/admin/_components/`: `AdminSessionBar`, `AdminForm`; `src/app/admin/issues/_components/`: `IssueRow`, `VariantCell`.
  - `formatIssueLabel` / `formatIssueKey` from `@/modules/issues` for «№11, 2026» and «2026-11».
  - The Admin area is Ukrainian-only and outside next-intl (project ADR-0006): Admin screens use `next/link` and none of the next-intl components.
- **State sources:** spec §5 AC-01 … AC-20; sad.md §4 UI architecture, §6 flows 1–8 (`alt` / `else` branches), §8 Crosscutting; [contracts/openapi.yaml](contracts/openapi.yaml) responses of `uploadVariantFile`; [api-sync-report.md](contracts/api-sync-report.md) §C (`SearchOutcome`, `ArticlePageResult`, `PreviewView`, `PreviewArticleView`, `CorrectResult`, `PublishCheck`, `PublishResult`) and its open question OQ-1.
- **Strings:** public strings in `messages/uk.json` + `messages/ru.json` (same keys); Admin strings in `src/app/admin/_lib/strings.ts`, Ukrainian only (CLAUDE.md i18n exception). The wording below is indicative; the meaning is the contract.
- **Owned elsewhere:** SCR-04 and SCR-06 (cover-archive), SCR-05 (the «Subscription» info page), SCR-07 (issue-create), SCR-12 (admin-login). Their sections below only name what this feature changes or relies on.

## Screens

### SCR-01 — Search page

Addresses: `/search` (empty page), `/search?q=…` (Ukrainian version), `/ru/search?q=…` (Russian version). A plain GET form whose question travels in the address (sad.md §4), so every outcome below is a state of one server-rendered page with status 200 that works without JavaScript; going back to, bookmarking or sharing the address shows the same state again (and counts as a search). Rendered per request, `Cache-Control: no-store`, `robots: noindex`; the page title is the constant «Пошук — ЗСЖ» / «Поиск — ЗОЖ» and **never repeats the question** (spec §6.1 search-spam). The search language is the page's locale, never guessed from the question (AC-05). Data: `searchArticles` → `SearchOutcome`, then `cardsFor(articleIds)` → `ArticleCard[]` (api-sync-report §C). **The question stays in the field in every state.**

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | No `q` in the address: h1 «Пошук статей», the empty field with `autofocus` and a muted hint «Опишіть питання своїми словами, наприклад: як знизити тиск без ліків». No search, nothing is counted. Reached from «Пошук» in the header (every public page) and from SCR-03. ux-flows US-01 entry; §C «no `q` → the empty search page» | `SiteHeader` (changed), `Label`, `Input`, `Button` | wireframe «SCR-01 default» |
| found | `SearchFound`, `fallback: false`: the field with the question, then an ordered list of 1 … 10 `ArticleCard`s, closest first; after the list **one** `SubscribeCall` (not on each card). AC-01; flow 1 «articles found» | `Input`, `Button`, `ArticleCard` (NEW) × ≤ 10, `SubscribeCall` (changed) | wireframe «SCR-01 found» |
| found — Russian fallback | Ukrainian version only, `SearchFound.fallback: true`: a `default` `Alert` above the cards «Українською нічого не знайдено. Ці статті — російською мовою.»; the cards are the Russian-variant articles, each linking to its one address on the Russian version (`Link` with `locale="ru"` → `/ru/archive/<key>/<slug>`), the card carries `lang="ru"`; then the `SubscribeCall`. On the Russian version this state never occurs. AC-05; flow 1 `opt` «no uk article left»; ux-flows US-03 | `Alert`, `ArticleCard` (NEW), `SubscribeCall` (changed) | wireframe «SCR-01 states» (fallback) |
| empty — nothing found | `{ kind: 'nothing' }`: under the field «Нічого не знайдено. Можливо, газета ще не писала про це.», a `Button` `variant="outline"` «До архіву» (→ SCR-04) and the `SubscribeCall`. **No loosely related articles.** On the Ukrainian version it comes only when neither a Ukrainian- nor a Russian-variant article passes the bar. AC-04; flow 1 «nothing close enough»; ux-flows US-02 | `Input`, `Button` (`asChild` + `Link`), `SubscribeCall` (changed) | wireframe «SCR-01 states» (nothing) |
| validation | `{ kind: 'invalid_question' }` — empty, only spaces or punctuation, or over 200 characters: the field keeps what was typed, gets `aria-invalid` and, under it (linked by `aria-describedby`), «Питання має містити від 1 до 200 символів тексту». No search, no results area. The field has **no** `maxLength`, so an over-long question is kept, not silently cut. AC-02; flow 1 «question empty, only punctuation or over 200 characters» | `Input` (`aria-invalid`), `Label`, field message (text) | wireframe «SCR-01 states» (validation) |
| error — too many searches | `{ kind: 'too_many' }` — the 21st search within a minute from this address: a `default` `Alert` «Забагато пошуків. Спробуйте ще раз за хвилину.» under the field, which keeps the question. No search. Neutral colour — the Reader did nothing wrong. AC-03b; flow 1 «20 searches from this address» | `Input`, `Alert` | wireframe «SCR-01 states» (too many) |
| error — unavailable | `{ kind: 'unavailable' }` — the monthly limit is reached, or the provider failed or timed out: a `default` `Alert` «Пошук тимчасово недоступний. Тим часом перегляньте архів номерів.» with a `Button` `variant="outline"` «До архіву» (→ SCR-04). The field keeps the question; the header and every other page keep working. No provider message is shown. AC-03; flow 1 «monthly limit reached» and «provider fails or times out» | `Input`, `Alert`, `Button` (`asChild` + `Link`) | wireframe «SCR-01 states» (unavailable) |
| loading | N/A: a plain GET form rendered on the server per request (sad.md §4, as cover-archive ADR-0001) — no client data fetching; the browser keeps the previous page and shows its own progress until the HTML arrives (spec §6: p95 ≤ 1.5 s). Card thumbnails reserve their box (`width` / `height`), so the list does not jump | — | — |

```text
SCR-01 default — 375 px
+-------------------------------------+
| ЗСЖ  Пошук Реклама Передплата UA RU |  SiteHeader (+ «Пошук», changed)
+-------------------------------------+
| Пошук статей                        |  h1
| +-----------------------------+---+ |
| | ▌                           | ⌕ | |  <form role="search" method=get>,
| +-----------------------------+---+ |  Label (sr-only) «Ваше питання»,
| Опишіть питання своїми словами,     |  Input type="search" name="q"
| наприклад: як знизити тиск без ліків|  autofocus; Button «Шукати»
+-------------------------------------+
```

```text
SCR-01 found — 375 px
+-------------------------------------+
| ЗСЖ  Пошук Реклама Передплата UA RU |
+-------------------------------------+
| Пошук статей                        |
| [ як знизити тиск без ліків   ][⌕]  |  the question kept
|                                     |
| +------+ Гіпертонія: що робити     |  ArticleCard (one stretched link:
| | cover| без таблеток              |  the title is the link, the whole
| | thumb| «…щоб знизити тиск, лікар |  card is clickable)
| | 64×90| радить щодня ходити 30    |  Excerpt: muted, in «…»
| +------+ хвилин…»                  |
|          №11, 2026                  |  formatIssueLabel, text
| ----------------------------------- |
| +------+ Сіль і тиск: міфи         |
| | cover| «…»                       |
| +------+ №9, 2026                  |
|   … up to 10 cards, closest first   |
|                                     |
| [ Оформити передплату ]             |  SubscribeCall — once per page
+-------------------------------------+
≥ 768 px: the same single column, max-w-2xl; the thumbnail grows to 80 px.
```

```text
SCR-01 states — 375 px (only the part under the h1 changes)

fallback (uk only)                    nothing
| [ бронхіт у дітей        ][⌕]  |    | [ ремонт автомобіля      ][⌕]  |
| +----------------------------+ |    | Нічого не знайдено. Можливо,   |
| | Українською нічого не      | |    | газета ще не писала про це.    |
| | знайдено. Ці статті —      | |    | [ До архіву ]                  |
| | російською мовою.          | |    | [ Оформити передплату ]        |
| +----------------------------+ |
| ArticleCard (ru) → /ru/archive/…|
| … [ Оформити передплату ]      |

validation                            too many / unavailable
| [ ?!?!                   ][⌕]  |    | [ тиск                   ][⌕]  |
|   ^ aria-invalid               |    | +----------------------------+ |
| ! Питання має містити від 1    |    | | Забагато пошуків. Спробуйте| |  Alert default
|   до 200 символів тексту       |    | | ще раз за хвилину.         | |
                                      | +----------------------------+ |
                                      unavailable: «Пошук тимчасово недоступний.
                                      Тим часом перегляньте архів номерів.» [ До архіву ]
```

Notes:
- **Card:** `ArticleCard` shows the title (`Link`, stretched over the card), the Excerpt as plain text (spec §6.1 — never HTML), the variant's Cover thumbnail (`coverPath(language, key, 'thumb')`, the same intrinsic ratio as `IssueTile`, `alt=""` because the title already names the card), and «№11, 2026». The first 3 thumbnails load eagerly, the rest lazily. A missing thumbnail keeps its box (as issue-create SCR-01 «thumbnail missing»).
- **Tags are never shown** (AC-13b).
- The form submits with `GET` to the same page of the current locale; it is the site's only search form (header entry is a link — owner decision of this run).

### SCR-02 — Article page

Addresses: `/archive/<key>/<slug>` for a Ukrainian-variant article, `/ru/archive/<key>/<slug>` for a Russian-variant one, e.g. `/ru/archive/2026-11/bronhit` (AC-18, ADR-0006). Rendered per request without a page cache; **indexable**, canonical = this address, no other-language counterpart; metadata from `generateMetadata`: `<title>` and `og:title` = the search-engine title, `description` and `og:description` = the search-engine description, `og:image` = the variant's **full** Cover at its absolute address (AC-19, sad.md flow 8). Data: `getArticlePage` → `ArticlePageResult` (api-sync-report §C). The interface is the page's locale, so a Russian-variant article always shows the Russian interface (AC-05).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | `{ kind: 'page' }`: at the top the variant's Cover thumbnail beside «№11, 2026» (plain text, **not a link** to the Issue page — spec §1 decision 2026-12-04); h1 the article title; the full text as blocks — `paragraph` → `<p>`, `subheading` → `<h2>` — rendered as React text, never HTML (sad.md §8). At the end of the text the end block (next rows). AC-06, AC-18; flow 3 «the slug is the article's current address» | `SiteHeader` (changed), plain `<p>` / `<h2>` per block | wireframe «SCR-02 default» |
| default — end block, both lists | Right after the text: the `SubscribeCall` and the `PhoneOrderCall` («Замовте весь номер за телефоном:» + a `tel:` button with `ORDER_PHONE`). Then «Ще з цього номера»: the first 10 of `more` (the articles that follow this one in paper order, wrapping to the variant's start); when `more` has over 10, a native `<details>` «Показати всі (77)» holds the rest. Then «Схожі статті»: up to 5 of `similar`, each with its «№9, 2026». The article never lists itself; every listed article is of the same language (enforced by the data). AC-06, AC-08, AC-09; flow 4 «lists have articles» | `SubscribeCall` (changed), `PhoneOrderCall` (NEW), `ArticleLinkList` (NEW) × 2 | wireframe «SCR-02 default» |
| default — «show all» expanded | The Reader opens the `<details>`: the rest of `more` appears in place under the first 10, continuing the same order — no new request, no new page, works without JavaScript; the summary turns into «Згорнути». AC-08; flow 4 `opt` «taps show all»; ux-flows «expands in place» | `ArticleLinkList` (NEW) | wireframe «SCR-02 end variants» |
| empty — a list with nothing to show | `more` is empty (a variant with one article) or `similar` is empty (no other-issue article of this language shares a tag): that list **and its heading** are left out; the `SubscribeCall` (and the phone offer) still show. With both empty the end block is the calls only. AC-08; flow 4 «a list is empty» | `SubscribeCall` (changed), `PhoneOrderCall` (NEW) | wireframe «SCR-02 end variants» |
| default — no phone configured | `ORDER_PHONE` is empty: `PhoneOrderCall` renders nothing, no placeholder; the `SubscribeCall` stays (spec §8 OQ, sad.md §7) | `SubscribeCall` (changed) | — (the phone lines absent) |
| redirect | `{ kind: 'moved', slug }` — an older address of a live article after a re-upload renamed it: `permanentRedirect()` (308) to the current address; no UI of its own. AC-15, AC-15b; flow 3 «an older address of a live article» | — | — (no UI) |
| error | `{ kind: 'not_found' }` — a malformed key or slug, no Published variant, an unknown slug, or an article removed by a re-upload: `notFound()` → **SCR-03** (404), identical for every case, never another article. AC-07, AC-15b; flow 3 «malformed» and «no Published variant, unknown slug, or removed» | — (SCR-03) | SCR-03 wireframe |
| loading | N/A: rendered on the server per request, no client data fetching (sad.md §4); the thumbnail reserves its box | — | — |

```text
SCR-02 default — 375 px (one column; text max-w-prose at every width)
+-------------------------------------+
| ЗСЖ  Пошук Реклама Передплата UA RU |  SiteHeader; UA/RU → the other
+-------------------------------------+  language's archive (cover-archive ADR-0003)
| +----+                              |
| |thmb| №11, 2026                    |  Cover thumbnail 64×90 + plain text
| +----+                              |
| Бронхіт: як допомогти собі вдома    |  h1
|                                     |
| Перший абзац статті…                |  <p> per paragraph block
| …                                   |
| Що каже лікар                       |  <h2> sub-heading
| Абзац…                              |
| ----------------------------------- |
| [ Оформити передплату ]             |  SubscribeCall
| Замовте весь номер за телефоном:    |  PhoneOrderCall
| [ ☎ +380 44 000 00 00 ]             |  Button outline asChild <a href="tel:…">
|                                     |
| Ще з цього номера                   |  h2 + ArticleLinkList
|  · Назва наступної статті           |
|  · …                      (10)      |
|  ▸ Показати всі (77)                |  <details> summary
|                                     |
| Схожі статті                        |  h2 + ArticleLinkList
|  · Кашель у дітей                   |
|    №9, 2026                         |  issue label, muted
|  · …                      (≤ 5)     |
+-------------------------------------+
```

```text
SCR-02 end variants — 375 px
show all expanded                     no similar, variant with one article
|  · … (first 10)                |    | [ Оформити передплату ]        |
|  ▾ Згорнути                    |    | Замовте весь номер…  [ ☎ … ]   |
|  · Назва статті 24             |    | (no «Ще з цього номера»,       |
|  · …                           |    |  no «Схожі статті»)            |
|  · Назва статті 11 (wrapped)   |
```

Notes:
- **Cover size:** a thumbnail on the page (≈ 64 px wide, `alt=""` beside the visible «№11, 2026»), the full Cover only as `og:image` — AC-06 is met without ~300 KB more on a phone; the design canon may enlarge it.
- **Tags are never shown** (AC-13b). The issue number is never a link (spec §1 decision 2026-12-04).
- `SubscribeCall` leads to `SUBSCRIPTION_URL` when it is set, else to the «Subscription» page (SCR-05).

### SCR-03 — Public «page not found»

`src/app/[locale]/not-found.tsx` — **owned by this feature** (AC-07); cover-archive built the step-4 version with the archive link only (cover-archive screens SCR-03). This feature adds the search link. The page answers every public address with nothing behind it: wrong archive addresses, removed or never-existing article addresses (also used by cover-archive and issue-create).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | `notFound()` from SCR-02 (error) or any other public page. HTTP 404, `noindex`, in the site's language: h1 «Сторінку не знайдено», one muted sentence «Такої сторінки немає. Пошукайте статтю або перегляньте архів номерів.», `Button` «Пошук» (→ SCR-01, empty) and `Button` `variant="outline"` «До архіву» (→ SCR-04). Nothing from the address is shown back. AC-07; flow 3 not-found branches; flow 8 «an address with nothing behind it» | `SiteHeader` (changed), `Button` (`asChild` + `Link`) | wireframe «SCR-03 default» |
| error / empty / loading | N/A: this screen *is* the error state of SCR-02 and the other public pages; it reads no data | — | — |

```text
SCR-03 default — 375 px
+-------------------------------------+
| ЗСЖ  Пошук Реклама Передплата UA RU |
+-------------------------------------+
| Сторінку не знайдено                |  h1
| Такої сторінки немає. Пошукайте     |  muted text, no part of the address
| статтю або перегляньте архів номерів|
|                                     |
| [ Пошук ]  [ До архіву ]            |  Button default / outline
+-------------------------------------+
HTTP 404, noindex
```

### SCR-04 — Archive

Owned by cover-archive (its SCR-01), unchanged. Here a destination only: «До архіву» on SCR-01 (`nothing`, `unavailable`) and SCR-03, and the language switch on SCR-02 (cover-archive ADR-0003: an article address maps to the other language's archive with the year hint, never to a counterpart article).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| all states | N/A: owned by cover-archive (its SCR-01 states); this feature builds and changes none of them | — | cover-archive screens SCR-01 |

### SCR-05 — Subscription destination

The existing «Subscription» info page (`src/app/[locale]/subscription/page.tsx`), unchanged as a page. **Change by this feature:** `SubscribeCall` reads `SUBSCRIPTION_URL` through `getEnv()` — set → an external link to the Ukrposhta subscription page (`<a>` with `rel="noopener"`); empty → `Link` to the «Subscription» page as today (spec §8 OQ, sad.md §7). Used on SCR-01 (`found`, `nothing`) and SCR-02.

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| all states | N/A: an existing info page (or an external Ukrposhta page) outside this feature; only the link to it changes (`SubscribeCall`, §New components) | — | cover-archive screens SCR-05 |

### SCR-06 — Issue page

Owned by cover-archive (its SCR-02), unchanged. It relies on the `article` rows this feature's publish writes (`variant_id`, `position`, `title`, current `slug` — sad.md §5 contract): each title now leads to a live SCR-02 instead of SCR-03.

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| all states | N/A: owned by cover-archive (its SCR-02 states), unchanged | — | cover-archive screens SCR-02 |

### SCR-07 — List of Issues

Owned by issue-create (its SCR-01). **Changes by this feature** (no new state class, only new content in existing ones):

| State | Change | Source-ref |
|---|---|---|
| default — cell «no articles yet» | «Завантажити статті» is a live link to `/admin/issues/<key>/<lang>/articles` (SCR-08, or SCR-09 when this session holds a preview of the variant) instead of the step-3 placeholder (`articlesLater`) | issue-create screens SCR-01 |
| default — cell «published» | Now occurs: «Опубліковано, 78 статей» from the real `ArticleCounts` (count of the variant's `article` rows, sad.md §5); «Замінити статті» → the same address. Still no delete action (issue-create AC-10) | issue-create screens SCR-01 |
| success | New notice after a publish: «Опубліковано 80 статей — №11, 2026, російська версія» (`PublishResult.ok.published`), anchored at the Issue. AC-14 | issue-create screens SCR-01 success |
| error — gone | New reason: «Цієї версії вже немає — жодна стаття не стала публічною» after a publish or correction on a variant deleted meanwhile (`PublishResult` / `CorrectResult` `not_found`; issue-create SCR-06). Flow 2 «the variant no longer exists», flow 6 «the variant was deleted meanwhile» | issue-create screens SCR-01 error |

### SCR-08 — Upload page

Address: `/admin/issues/<key>/<lang>/articles`, e.g. `/admin/issues/2026-11/ru/articles`, when this Admin session holds **no** preview of the variant (with a preview the same address renders SCR-09; `?new=1` from SCR-09's «Завантажити інший файл» forces this form). `requireAdminPage` first. The page looks the variant up by key and language through `issues` (AC-17). A client form on `AdminForm` sends the file with `fetch` to `POST /admin/api/variants/{variantId}/articles` (`uploadVariantFile`) — addressed by the variant id the page resolved, so a stale tab never uploads into a recreated variant.

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | The variant exists and has no published articles. «← Номери» (→ SCR-07 at the Issue); h1 «№11, 2026 — російська версія: статті»; «Файл Word» `Label` + `Input type="file" accept=".docx"` with the chosen file's name; hint «.docx, до 10 МБ»; «Завантажити» and «Скасувати» (→ SCR-07). AC-10; flow 5 «variant exists, no preview» | `AdminSessionBar`, `AdminForm`, `Label`, `Input`, `Button` | wireframe «SCR-08» |
| default — replace | The variant is Published: as default plus a `destructive` `Alert` above the field «Публікація замінить 78 опублікованих статей цієї версії. До публікації читачі бачать їх як зараз.» (the count from `ArticleCounts`). AC-15; flow 5 «with a replace warning if the variant is already published» | `Alert` (destructive), as default | wireframe «SCR-08» |
| pending | After «Завантажити»: the button reads «Читаю файл…» and is disabled with the field; under it «Це може тривати до 30 секунд.» (`role="status"`). No progress bar — the server reports no percentage. Spec §6 (≤ 30 s); ux-flows «the Admin needs to see that the file is being read» | `Button` (disabled), `AdminForm` | wireframe «SCR-08» (pending line) |
| validation — file refused | `uploadVariantFile` 400 `details.file.reason` (or the browser's size pre-check for > 10 MB): a `destructive` `Alert` at the top, where focus lands: `file_required` «Оберіть файл»; `file_too_large` «Файл більший за 10 МБ»; `legacy_format` «Це файл .doc (.rtf, .odt) — відкрийте його у Word і збережіть як .docx»; `not_docx` «Це не документ Word у форматі .docx»; `unreadable` «Файл не вдається прочитати — можливо, він пошкоджений»; `no_titles` «У файлі не знайдено заголовків статей»; `details.body = malformed` → as `error`. The field is emptied for a new choice; nothing changes in the variant, an existing preview is kept. AC-12; flow 5 «over 10 MB, not a .docx, unreadable, or no article titles found» | `Alert` (destructive), `Input` | wireframe «SCR-08» (refused) |
| error — no variant | Opened for an Issue or language with no variant (e.g. Issue №12 not created, or its Ukrainian variant missing), or `uploadVariantFile` 404 (deleted meanwhile): a `destructive` `Alert` «Спершу створіть номер і його версію з обкладинкою.» with «До номерів» (→ SCR-07); **no file field**. AC-17; flow 5 «the Issue or this variant does not exist»; contract `VariantMissing` | `Alert` (destructive), `Button` (`variant="link"`, `asChild`) | wireframe «SCR-08» (no variant) |
| error | `uploadVariantFile` 500 or a network failure: `Alert` «Не вдалося прочитати файл. Спробуйте ще раз.»; nothing kept. Contract `InternalError` | `Alert` (destructive) | — |
| session ended | `uploadVariantFile` 401: `AdminForm` goes to SCR-12 (expired); nothing was read or kept. After signing in the Admin is back on this page with `form.restored` + `form.chooseFileAgain`. AC-16; flow 5 «session ended»; contract `SessionEnded` | `AdminForm`, `Alert` | admin-login screens SCR-03 «form session-ended» |
| redirect | No valid session when the page is opened → SCR-12. AC-16; flow 5 «no valid Admin session» | — (SCR-12) | — |
| success | 200 `PreviewCreated` → the same address renders SCR-09. AC-10 | — (SCR-09) | SCR-09 wireframe |
| empty | N/A: a form for one file | — | — |
| loading | N/A: server-rendered page; the only wait is `pending` | — | — |

```text
SCR-08 — 375 px (one column at every width; max-w-md)
+-------------------------------------+
| ЗСЖ · Адмінка   Ви увійшли [Вийти]  |  AdminSessionBar
+-------------------------------------+
| ← Номери                            |  Button variant="link"
| №11, 2026 — російська версія:       |  h1
| статті                              |
| +---------------------------------+ |
| | ! Публікація замінить 78        | |  Alert destructive — replace only
| |   опублікованих статей цієї     | |
| |   версії. До публікації читачі  | |
| |   бачать їх як зараз.           | |
| +---------------------------------+ |
| Файл Word                           |  Label
| [ Обрати файл ]  11 rus 2026.docx   |  Input type="file" accept=".docx"
| .docx, до 10 МБ                     |  hint
|                                     |
| [ Завантажити ]  [ Скасувати ]      |  Button default / ghost
+-------------------------------------+
pending:   [ Читаю файл… ] (disabled)  «Це може тривати до 30 секунд.»
refused:   Alert destructive at the top, e.g. «Це файл .doc — відкрийте його у Word
           і збережіть як .docx»; the field emptied
no variant: Alert destructive «Спершу створіть номер і його версію з обкладинкою.»
           [До номерів] — no file field, no buttons
```

### SCR-09 — Preview

Address: `/admin/issues/<key>/<lang>/articles` when this Admin session holds a preview of the variant (ADR-0002); optional notices in the address after an action (`?notice=blocked|stale|failed`). `requireAdminPage` first. Server-rendered per request, `no-store`. Data: `PreviewView` (api-sync-report §C). Every correction is a small form posting a server action `correctPreview(variantId, version, correction)` that applies at once — there is no separate «save» (sad.md §4); the page re-renders with the new `version`. **Nothing of it is visible to Readers** (AC-16).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | A first upload (`replaces: null`). «← Номери»; h1 «№11, 2026 — рос.: перегляд статей»; a summary line «80 статей · 3 без тегу · 1 виключено»; «Опублікувати» (→ SCR-11) and «Завантажити інший файл» (→ SCR-08 `?new=1`, its file replaces this preview). Then one `PreviewRow` per article in paper order: «12.», the title as a link (→ SCR-10), the beginning of the text (2 lines), the length «4 120 знаків», the tags as text («Теги: Бронхит» — a rubric label already the first tag) or a `Badge` «Без тегу» / «SEO-назва» / «SEO-опис» per `problems`; actions «↑ Приєднати до попередньої» (`join_previous`; absent on the first row) and «Виключити» (`exclude`). AC-10, AC-11, AC-13b; flow 5 «readable file», flow 6 | `AdminSessionBar`, `Button`, `PreviewRow` (NEW) × N, `Badge` (shadcn add) | wireframe «SCR-09» |
| default — fragment / excluded | A row proposed as a non-article (`fragment: true`, e.g. the cover teaser lines) carries a `Badge` «Схоже, не стаття»; an excluded row (`excluded: true`) is muted with «Не буде опубліковано» and «Повернути» instead of «Виключити»; it counts in neither the publish count nor the problems. AC-11; ADR-0003 fragments | `PreviewRow` (NEW), `Badge` | wireframe «SCR-09» (row 1) |
| default — replace | `replaces` is a number: a `destructive` `Alert` under the h1 «Публікація замінить 78 опублікованих статей.»; each row shows «Замінює: <earlier title>» or a `Badge` «Нова стаття» (`match: null`), and `Badge`s «Текст змінено — перевірте» (`textChanged`) and «Адреса зміниться» (`addressChanged`); after the rows a section «Буде видалено (3)» lists `removed` titles (their addresses will answer «page not found»). AC-15; flow 7 | `Alert` (destructive), `PreviewRow` (NEW), `Badge` | wireframe «SCR-09» |
| pending | A correction is being applied: its button is disabled and reads «…» until the page re-renders; the other rows stay usable. Sad.md §4 «small server actions applied at once» | `Button` (disabled) | — |
| validation — publishing blocked | `PublishCheck.blocked` (SCR-11 sends back here) or `PublishResult` `validation_error`: a `destructive` `Alert` at the top, focus on it: «Не можна опублікувати:» then «Без тегу — кожна стаття має мати хоча б один тег:» with each untagged article's title as a link to its SCR-10, and «Назва для пошукових систем має бути від 1 до 70 символів / опис — від 1 до 160:» with each article and field as a link. The named rows carry their `Badge`s. AC-13, AC-20; flow 2 «an article without a tag, or a search-engine field out of limits»; ux-flows US-07, US-10 | `Alert` (destructive), `next/link`, `PreviewRow` (NEW) | wireframe «SCR-09» (blocked) |
| conflict — preview changed | `CorrectResult` / `PublishResult` `conflict / preview_changed` (another tab corrected it, a new file replaced it): the **current** preview renders with a `default` `Alert` «Перегляд змінився в іншій вкладці або новим файлом. Показано поточний — перевірте й повторіть дію.»; nothing of the refused action was applied. Flow 6 «the preview changed since this page was opened»; api-sync-report OQ-1 (publish) | `Alert` | — |
| error — publishing failed | `PublishResult` `internal_error` (the provider or the commit failed): a `destructive` `Alert` «Не вдалося опублікувати. Жодна стаття не стала публічною (опубліковані раніше лишилися як були). Перегляд з усіма виправленнями й тегами збережено — спробуйте ще раз.» with «Опублікувати» still available. AC-14; flow 2 «provider fails» and «commit fails»; flow 7 failure | `Alert` (destructive), `Button` | — |
| error — variant gone | `CorrectResult` / `PublishResult` `not_found`: → SCR-07 `error — gone`. Flow 2 «the variant no longer exists», flow 6 «the variant was deleted meanwhile» | — (SCR-07) | SCR-07 changes |
| session ended | Any action answers `SessionEnded`, or the page is opened without a session: → SCR-12 (expired); the preview is lost with the session (AC-10); after signing in the Admin lands on SCR-08 of the variant. AC-16; flow 6 «session ended» | — (SCR-12) | — |
| empty | N/A: a preview always has at least one article — a file without titles is refused as `no_titles` (contract `PreviewSummary.article_count ≥ 1`); with no preview the address renders SCR-08 | — | — |
| loading | N/A: server-rendered per request; the only waits are `pending` and SCR-08's file reading | — | — |

```text
SCR-09 — 375 px, replace mode (max-w-3xl at wider widths, rows stay one column)
+-------------------------------------+
| ЗСЖ · Адмінка   Ви увійшли [Вийти]  |
+-------------------------------------+
| ← Номери                            |
| №11, 2026 — рос.: перегляд статей   |  h1
| 79 статей · 3 без тегу · 1 виключено|  summary
| +---------------------------------+ |
| | ! Публікація замінить 78        | |  Alert destructive — replace only
| |   опублікованих статей.         | |
| +---------------------------------+ |
| [ Опублікувати ]                    |  → SCR-11
| [ Завантажити інший файл ]          |  Button outline → SCR-08 ?new=1
| ----------------------------------- |
| 1. Обложка: анонсы номера           |  PreviewRow — excluded: muted
|    [Схоже, не стаття]               |  Badge
|    Не буде опубліковано [Повернути] |
| ----------------------------------- |
| 2. БРОНХИТ: как помочь себе    →    |  title link → SCR-10
|    «Первый абзац статьи, начало     |  beginning, 2 lines
|    текста…» · 4 120 знаків          |  length
|    Теги: Бронхит                    |  rubric label = first tag
|    Замінює: Бронхит у детей         |  match
|    [Текст змінено — перевірте]      |  Badge
|    [Адреса зміниться]               |  Badge
|    [↑ Приєднати] [ Виключити ]      |  Button sm outline / ghost
| ----------------------------------- |
| 3. Письмо читателя             →    |
|    «…» · 980 знаків                 |
|    [Без тегу] [Нова стаття]         |  Badge (problem / no match)
|    [↑ Приєднати] [ Виключити ]      |
|   …                                 |
| Буде видалено (3)                   |  h2 — replace only
|  · Старая статья 1                  |
|  · …                                |
+-------------------------------------+

blocked — the top of the page
| +---------------------------------+ |
| | ! Не можна опублікувати:        | |  Alert destructive, focus here
| |   Без тегу — кожна стаття має   | |
| |   мати хоча б один тег:         | |
| |   · Письмо читателя →           | |  links → SCR-10
| |   Назва для пошукових систем    | |
| |   1–70 / опис 1–160 символів:   | |
| |   · Статья 7 — опис →           | |
| +---------------------------------+ |
```

Notes:
- If every article is excluded, «Опублікувати» is disabled with the hint «Немає статей для публікації» (only the corrected list is published, AC-11).
- Row actions are plain forms with buttons, so they work without JavaScript; each sends the page's `version`.
- Text from the file (titles, beginnings, tags) is rendered as React text, never HTML (sad.md §8).

### SCR-10 — Preview article

Address: `/admin/issues/<key>/<lang>/articles/<ref>`. `requireAdminPage` first. Server-rendered per request, `no-store`. Data: `PreviewArticleView` (api-sync-report §C). Each block below is its own form posting `correctPreview` with the page's `version` and one `Correction` op; tag changes are saved at once by `TagInput`.

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | «← Усі статті» (→ SCR-09 at this row) and «Стаття 2 з 79». **Назва:** `Input` + «Зберегти назву» (`edit_title`). **Текст:** one `Textarea` per block in order — a sub-heading block labelled «Підзаголовок» — and before every block but the first a link-button «✂ Нова стаття з цього абзацу» (`split`, `atBlock`); «Зберегти текст» sends the whole body (`edit_text`); an emptied block is dropped. **Теги:** `TagInput` (`set_tags`) — the rubric label already a tag, removable. **Для пошукових систем:** «Назва» `Input` with a live counter «41/70» and «Опис» `Textarea` with «148/160», both prefilled within the limits, «Зберегти» (`set_seo`). At the bottom «Виключити статтю» (`exclude`). AC-11, AC-13b, AC-19; flow 6 opening view | `AdminSessionBar`, `Label`, `Input`, `Textarea` (shadcn add), `Button`, `TagInput` (NEW) | wireframe «SCR-10» |
| default — tag suggestions | The Admin types in `TagInput`: after a short pause it calls `suggestTags(variantId, text)` and lists same-language tags already used, in their first saved spelling; Enter or a tap adds one; typing «бронхит» when «Бронхит» exists adds «Бронхит». Never a tag of the other language. AC-13b; flow 6 `opt` «the Admin types a tag» | `TagInput` (NEW) | wireframe «SCR-10» (Теги) |
| default — replace | `match` present (a re-upload): a section «Попередня версія»: a native `<select>` of `matchOptions` in paper order («2. Бронхит у детей»), plus «Нова стаття (без попередньої)»; an option held by another article reads «… — зіставлено зі статтею 14»; changing it posts `set_match`. Under it `Badge`s «Текст змінено — перевірте» / «Адреса зміниться» and the note «Теги й опис для пошукових систем узято з попередньої версії». AC-15; flow 7 | native `<select>` + `Label`, `Badge` | wireframe «SCR-10» (Попередня версія) |
| default — excluded | `excluded: true`: a `default` `Alert` at the top «Цю статтю виключено — її не буде опубліковано.» with «Повернути»; the fields stay editable. AC-11 | `Alert`, `Button` | — |
| success | A save that keeps the Admin here (title, text, tags, search-engine fields, match): the page re-renders with a `role="status"` line «Збережено» by that block. `split`, `join_previous` and `exclude` from here return to SCR-09 at the row, because the list itself changed. AC-11; flow 6 «valid» | text status | — |
| pending | A block's button is disabled and reads «Збереження…» while its action runs | `Button` (disabled) | — |
| validation — search-engine fields | `CorrectResult` `validation_error` with a `SeoFieldError`: the field gets `aria-invalid` and «Має бути від 1 до 70 символів» (title) / «від 1 до 160 символів» (description) under it, the typed value kept; the counter turns destructive. The rest of the correction was saved (non-null `version`). AC-20; flow 6 «a search-engine title empty or over 70…» | `Input` / `Textarea` (`aria-invalid`), field message | wireframe «SCR-10» (validation line) |
| validation — issue number as a tag | `CorrectionError` `field: 'tags', rule: 'issue_number'`: under `TagInput` «Номер випуску не може бути тегом: «№11»» and the chip is not added. AC-13b | `TagInput` (NEW) | — |
| conflict — match taken | `CorrectResult` `conflict / match_taken`: a `destructive` `Alert` «Цю статтю вже зіставлено зі статтею «Кашель у детей» — спершу змініть зіставлення там.» with a link to that article's SCR-10 (`heldBy.ref`); the select returns to the current match. Flow 7 «the earlier article is already matched to another new article» | `Alert` (destructive), `next/link` | — |
| conflict — preview changed | `conflict / preview_changed` → SCR-09 `conflict — preview changed` (the current preview). Flow 6 stale branch | — (SCR-09) | — |
| error — not found | An unknown `ref` (merged away, or from another preview) → SCR-09; `CorrectResult` `not_found` (variant deleted) → SCR-07 `error — gone`. api-sync-report §C «unknown `ref` → back to SCR-09»; flow 6 | — (SCR-09 / SCR-07) | — |
| session ended | `SessionEnded` → SCR-12 (expired), the preview lost; after signing in → SCR-08 of the variant. AC-16; flow 6 | — (SCR-12) | — |
| empty | N/A: an article always has a title and at least one block | — | — |
| loading | N/A: server-rendered; the only waits are `pending` and the suggestions, which appear when ready without blocking typing | — | — |

```text
SCR-10 — 375 px (max-w-2xl at wider widths)
+-------------------------------------+
| ← Усі статті          Стаття 2 з 79 |
| Назва                               |  Label
| [ БРОНХИТ: как помочь себе       ]  |  Input
| [ Зберегти назву ]                  |
|                                     |
| Текст                               |
| [ Первый абзац статьи…           ]  |  Textarea per block
| [                                ]  |
|   ✂ Нова стаття з цього абзацу      |  Button variant="link" (split)
| Підзаголовок                        |  label of a sub-heading block
| [ Что говорит врач               ]  |
|   ✂ Нова стаття з цього абзацу      |
| [ Абзац…                         ]  |
| [ Зберегти текст ]   Збережено ✓    |  role="status" after a save
|                                     |
| Теги                                |
| (Бронхит ×) [ каш|              ]   |  TagInput: chips + field
|   · Кашель                          |  suggestions (ru only)
|   · Кашель у детей                  |
|                                     |
| Для пошукових систем                |  h2
| Назва                         41/70 |  counter
| [ Бронхит: как помочь себе — ЗОЖ ]  |
| Опис                        148/160 |
| [ …                              ]  |  Textarea
| ! Має бути від 1 до 160 символів    |  validation only
| [ Зберегти ]                        |
|                                     |
| Попередня версія                    |  replace only
| [ 2. Бронхит у детей          ▾ ]   |  native <select> (set_match)
| [Текст змінено — перевірте]         |  Badge
| Теги й опис узято з попередньої     |
| версії.                             |
|                                     |
| [ Виключити статтю ]                |  Button ghost
+-------------------------------------+
```

### SCR-11 — Publish confirmation

Address: `/admin/issues/<key>/<lang>/articles/publish`. `requireAdminPage` first. A **page of its own**, not a dialog — as issue-create's delete confirmation (its SCR-05): it works without JavaScript, fits 375 px without an overlay, needs no new primitive, and the browser's «back» is a cancel. On open the page runs `PublishCheck` (the publish rules first, flow 7 → flow 2); the form is an `AdminForm` around `publishVariant(variantId, version)` with `version` as a hidden field, so exactly the confirmed preview is published (api-sync-report OQ-1).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default — first publish | `PublishCheck` `ready`, `replaces: null`: «← До перегляду»; h1 «Опублікувати статті №11, 2026 — російська версія?»; a `destructive` `Alert` «80 статей стануть публічними: з'являться в пошуку, в архіві та за своїми адресами. Скасувати публікацію неможливо.»; «Так, опублікувати» and «Скасувати» (→ SCR-09). AC-14; ux-flows Platform decisions «every publish passes a confirmation step» | `AdminForm`, `Alert` (destructive), `Button` | wireframe «SCR-11» (first) |
| default — replace | `ready` with counts: the `Alert` reads «78 опублікованих статей буде замінено 79 новими. 3 буде видалено — їхні адреси стануть «сторінку не знайдено». У 5 статей зміниться адреса — старі адреси вестимуть на нові. Скасувати неможливо.» (lines without a count are left out). AC-15, AC-15b; flow 7 confirmation | `AdminForm`, `Alert` (destructive), `Button` | wireframe «SCR-11» |
| pending | After «Так, опублікувати»: the button reads «Публікую… (до 2 хвилин)», both buttons disabled, so a double click sends once. Spec §6 (≤ 2 min); sad.md §7 150 s read timeout | `Button` (disabled), `AdminForm` | wireframe «SCR-11» (pending line) |
| cancel | «Скасувати» or the browser's back → SCR-09, nothing changed. Flow 7 «the Admin cancels» | `Button` (`variant="ghost"`, `asChild`) | — |
| redirect — blocked | `PublishCheck` `blocked` on open → SCR-09 `validation — publishing blocked`; the confirmation never shows a blocked publish. AC-13, AC-20 | — (SCR-09) | — |
| redirect — no preview | `PublishCheck` `no_preview` (signed in again, or already published in another tab) → SCR-08 of the variant | — (SCR-08) | — |
| success | `PublishResult` `ok` → SCR-07 `success` «Опубліковано 80 статей — №11, 2026, російська версія» at the Issue; all articles readable, searchable and listed at once. AC-14; flow 2 «committed» | — (SCR-07) | SCR-07 changes |
| validation | `PublishResult` `validation_error` (a rule broke since the page opened) → SCR-09 `validation — publishing blocked`. Flow 2 | — (SCR-09) | — |
| conflict — preview changed | `PublishResult` `conflict / preview_changed` → SCR-09 `conflict — preview changed`; nothing published. Api-sync-report OQ-1 (open for `sequences`) | — (SCR-09) | — |
| error — failed | `PublishResult` `internal_error` → SCR-09 `error — publishing failed`, the preview kept. AC-14; flow 2 «provider fails», «commit fails» | — (SCR-09) | — |
| error — variant gone | `PublishResult` `not_found` → SCR-07 `error — gone`. Flow 2 «the variant no longer exists» | — (SCR-07) | — |
| session ended | `SessionEnded` → SCR-12 (expired): nothing published, the preview lost; after signing in → SCR-08 to upload the file again. AC-16; ux-flows US-07 «session ended» | — (SCR-12) | — |
| empty | N/A: a confirmation with no list | — | — |
| loading | N/A: server-rendered; the only wait is `pending` | — | — |

```text
SCR-11 — 375 px, replace
+-------------------------------------+
| ЗСЖ · Адмінка   Ви увійшли [Вийти]  |
+-------------------------------------+
| ← До перегляду                      |
| Опублікувати статті №11, 2026 —     |  h1
| російська версія?                   |
| +---------------------------------+ |
| | ! 78 опублікованих статей буде  | |  Alert destructive
| |   замінено 79 новими.           | |
| |   3 буде видалено — їхні адреси | |
| |   стануть «сторінку не          | |
| |   знайдено».                    | |
| |   У 5 статей зміниться адреса — | |
| |   старі вестимуть на нові.      | |
| |   Скасувати неможливо.          | |
| +---------------------------------+ |
| [ Так, опублікувати ]               |  Button default
| [ Скасувати ]                       |  Button ghost → SCR-09
+-------------------------------------+
first publish: «80 статей стануть публічними: з'являться в пошуку, в архіві
               та за своїми адресами. Скасувати публікацію неможливо.»
pending:       [ Публікую… (до 2 хвилин) ] (disabled)  [ Скасувати ] (disabled)
```

### SCR-12 — Admin sign-in page

Owned by admin-login (its SCR-01), unchanged. This feature relies on its «session expired» state (`expired=1`) and the `next` return: from SCR-08 back to SCR-08; from SCR-09, SCR-10 and SCR-11 back to SCR-08 of the variant, because the preview ended with the session (AC-10, AC-16).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| all states | N/A: owned by admin-login (its SCR-01 states), unchanged | — | admin-login screens SCR-01 |

## New components

| Component | Why no existing primitive fits | Registered in design-system |
|---|---|---|
| `ArticleCard` (`src/components/`) | One search result: the article title as a stretched link to its article page (in the card's own language, AC-05), the Excerpt as plain text, the variant's Cover thumbnail and «№11, 2026» (AC-01). `IssueTile` is one link to an **Issue** page with only a caption, and a link cannot be nested inside it. Reuses `IssueTile`'s thumbnail ratio (SCR-01) | pending — `docs/design-system.md` does not exist yet |
| `ArticleLinkList` (`src/components/`) | A heading plus a list of article titles linking to their pages, each with an optional muted «№9, 2026», the first N visible and the rest in a native `<details>` («Показати всі (77)»). Used twice per article page («Ще з цього номера», «Схожі статті», AC-08) and left out when empty. No list or disclosure primitive exists | pending |
| `PhoneOrderCall` (`src/components/`) | The «order the whole issue by phone» offer: reads `ORDER_PHONE` through `getEnv()` and renders a `tel:` button, or nothing when it is empty (AC-06, spec §8). sad.md §8 asks for one component per configured call, as `SubscribeCall` (SCR-02) | pending |
| `PreviewRow` (`src/app/admin/issues/[key]/[lang]/articles/_components/`) | One article of the preview: number, title link, beginning, length, tags or problem badges, the re-upload match and marks, and the join / exclude forms that carry the preview `version` (AC-10, AC-11, AC-13, AC-15). Repeated ~80 times on SCR-09; `IssueRow` / `VariantCell` render Issues, not articles | pending |
| `TagInput` (same folder, client) | Tag chips with remove, a text field that asks `suggestTags` while typing and adds on Enter or tap, saving through `set_tags` at once and showing the issue-number refusal (AC-13b). `Input` alone has no chips or suggestion list; the inventory has no combobox (SCR-10) | pending |

**shadcn primitives added** (through `npx shadcn add`, not hand-rolled — CLAUDE.md UI):

| Primitive | Used on |
|---|---|
| `Badge` (`src/components/ui/badge.tsx`) | SCR-09, SCR-10 — problem, fragment, match and change marks |
| `Textarea` (`src/components/ui/textarea.tsx`) | SCR-10 — text blocks and the search-engine description |

**Changed components** (existing, behaviour changed by this feature — no new primitive):

| Component | Change | Screens |
|---|---|---|
| `SiteHeader` (`src/components/site-header.tsx`) | Gains «Пошук» / «Поиск» as the first navigation link → the search page of the current locale (owner decision of this run: a link, not a field in the header) | every public page; SCR-01, SCR-02, SCR-03 |
| `SubscribeCall` (`src/components/subscribe-call.tsx`) | Reads `SUBSCRIPTION_URL` through `getEnv()`: set → an external link; empty → `Link` to the «Subscription» page as today (spec §8, sad.md §7) | SCR-01, SCR-02 (and cover-archive's pages) |
| «Page not found» (`src/app/[locale]/not-found.tsx`) | Adds the «Пошук» button beside «До архіву» (new key `NotFound.toSearch` in both message files) | SCR-03 |
| `VariantCell` (`src/app/admin/issues/_components/`) | «Завантажити статті» / «Замінити статті» link to `/admin/issues/<key>/<lang>/articles`; the published count comes from the real `ArticleCounts` | SCR-07 |
| Admin strings (`src/app/admin/_lib/strings.ts`) | New `issues.done.published` and the gone-after-publish error; a new `articles` group for SCR-08 … SCR-11 | SCR-07 … SCR-11 |
