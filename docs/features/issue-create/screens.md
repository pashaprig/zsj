---
status: approved         # draft | approved
feature_size: "M"
tool: "code"
updated_at: "2026-11-29"
---

# Screens — issue-create

> The canonical **screen manifest** — every screen in every state — produced by `screens` (between
> `api` and `tasks`) and read by `tasks` (each `ui` task cites SCR ids + states), `implement`
> (builds the screen to the declared states) and `review` (the built screen must match this).
> Downstream stages reference **only this manifest** — never the raw Figma / `.pen` file.

## Source

- **Tool:** code. `docs/design-system.md` does not exist yet because the owner builds the design canon last, for all features together. This run therefore uses `code` mode by default, not as a fallback. The design canon must later confirm or restyle these wireframes.
- **File:** inline wireframes below, **mobile-first at 375 px** (ux-flows Platform decisions; the owner's posture for every layout, the Admin area included). The Admin shell (`src/app/admin/layout.tsx`, `max-w-5xl`) stays; wider layouts are noted per screen.
- **Component inventory used:** the canon does not exist yet, so the inventory is what the repo has today:
  - `src/components/ui/`: `Button` (variants `default` / `secondary` / `outline` / `ghost` / `link`, sizes `sm` / `default` / `lg`, `asChild`), `Input`, `Label`, `Alert` (variants `default` / `destructive`).
  - `src/app/admin/_components/`: `AdminSessionBar`, `AdminForm` (session-aware form wrapper; extended by this feature — §New components, «Changed components»).
  - `formatIssueLabel` / `formatIssueKey` from `@/modules/issues` for «№7–8, 2026» and «2026-07-08».
  - Not usable here: `IssueTile`, `YearSwitcher`, `SiteHeader`, `LanguageSwitcher` — they depend on next-intl and `@/i18n/navigation`, and the Admin area is Ukrainian-only and outside next-intl (project ADR-0006). Admin links use `next/link`.
- **State sources:** spec §5 AC-01 … AC-13; sad.md §6 flows 1–5 and Cross-cutting (`alt` / `else` branches), §4 UI architecture (pictures held in the page, browser pre-check, `AdminForm` treats a 401 as `session_ended`); [contracts/openapi.yaml](contracts/openapi.yaml) responses of `createIssue`, `addVariant`, `replaceCover`, `getAdminCover`; [api-sync-report.md](contracts/api-sync-report.md) §C (`IssueList`, `DeleteVariantResult`).
- **Strings:** every Admin string lives in `src/app/admin/_lib/strings.ts`, Ukrainian only (CLAUDE.md i18n exception). The wording below is indicative; the meaning is the contract. The existing `form.restored` and `form.chooseFileAgain` strings are reused as they are.
- **Owned elsewhere:** SCR-06 (article-search), SCR-07 and SCR-08 (admin-login), SCR-09 and SCR-10 (cover-archive, article-search). Their sections below only name what this feature changes or relies on.

## Screens

### SCR-01 — List of Issues

Address: `/admin/issues`, `/admin/issues?year=2019` (an open year), with an optional notice after an action, e.g. `?year=2026&done=created&at=2026-11#2026-11`. `requireAdminPage` first. Server-rendered per request, `no-store`. Data: `listIssues(openYear?)` → `IssueList` (api-sync-report §C).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | Issues exist. h1 «Номери» and «+ Створити номер». One year heading per year that has an Issue, newest first. The open year (from the address if it has Issues, else the newest) shows its rows, newest number first, a double issue at its higher number. Every other year is a closed heading link `?year=YYYY`, and its Covers are not loaded. Each row: «№11, 2026» and one cell per language, `uk` then `ru`, in one of three cell states (below). AC-07; flow 5 «Issues exist» | `AdminSessionBar`, `Button` (`asChild` + `next/link`), `IssueRow` (NEW), `VariantCell` (NEW) | wireframe «SCR-01 default» |
| default — cell «no variant» | The Issue has no variant in this language. A neutral «Немає версії», not an error colour, with «+ Додати». AC-05, AC-07 | `VariantCell` (NEW), `Button` (`variant="outline"`, `size="sm"`) | wireframe «SCR-01 default» (ru cell of №12) |
| default — cell «no articles yet» | The variant exists and `published_at` is null, also while a preview of its articles is open. Cover thumbnail from `/admin/covers/<variant id>/thumb`, «Ще без статей», actions «Завантажити статті» (→ SCR-06), «Замінити обкладинку» (→ SCR-04) and «Видалити» (→ SCR-05). AC-01, AC-07 | `VariantCell` (NEW), `Button` | wireframe «SCR-01 default» |
| default — cell «published» | `published_at` is set. Thumbnail, «Опубліковано, 78 статей», actions «Замінити статті» (→ SCR-06) and «Замінити обкладинку». **No delete action.** The count comes through `ArticleCounts`; until article-search wires it, no variant is published, so this cell does not occur. AC-07, AC-10 | `VariantCell` (NEW), `Button` | wireframe «SCR-01 default» |
| year opened | The Admin follows a closed year's link: the page renders with that year open and loads its thumbnails. Flow 5 `opt` «opens a closed year» | as default | wireframe «SCR-01 default» |
| empty | No Issues at all. h1 «Номери», «Номерів ще немає.» and «+ Створити номер». Flow 5 «no Issues at all»; ux-flows US-03 | `Button` | wireframe «SCR-01 empty» |
| success | Back from an action. A `default`-variant `Alert` at the top names what happened, and the page is anchored at the Issue's row (`#<key>`): «Створено №11, 2026» (AC-01, `createIssue` 201), «Додано українську версію №11, 2026» (AC-05, `addVariant` 201), «Обкладинку замінено» (AC-08, `replaceCover` 200), «Видалено №12, 2026» / «Видалено українську версію №11, 2026» (AC-09, `DeleteVariantResult.ok`). The notice is announced (`role="status"`) and shown once; reloading the address shows it again, which is harmless | `Alert`, `IssueRow` (NEW) | wireframe «SCR-01 success» |
| error — refused or gone | Back from an action that could not happen. A `destructive` `Alert`: «Цю версію не можна видалити: її статті опубліковані, і посилання читачів мають працювати» (AC-10, `reason: variant_published`); «Цієї версії вже немає» (flow 2 / flow 3 «gone», `not_found`); «Цього номера вже немає» (flow 4 «Issue no longer exists», `addVariant` 404). The list shows the current data | `Alert` | wireframe «SCR-01 success» (same place, destructive) |
| thumbnail missing | `getAdminCover` answers 404 (a file lost on disk, sad.md §6 flow 5 flag). The thumbnail's fixed box keeps its size and shows the `alt` text «Обкладинка недоступна»; the actions still work, so «Замінити обкладинку» fixes it | `VariantCell` (NEW) | — (same box as the thumbnail) |
| redirect | No valid Admin session: the guard sends the Admin to SCR-08 with `next=/admin/issues…`; nothing of the list renders. AC-12; Cross-cutting | — (SCR-08) | admin-login screens SCR-01 |
| loading | N/A: rendered on the server per request, no client data fetching (sad.md §4). Thumbnails have a fixed box (`width` / `height`), and the first row loads eagerly while the rest load lazily, so the list does not jump | — | — |

```text
SCR-01 default — 375 px
+-------------------------------------+
| ЗСЖ · Адмінка        Ви увійшли [Вийти] |  AdminSessionBar
+-------------------------------------+
| Номери          [ + Створити номер ] |  h1 + Button
|                                     |
| ▾ 2026                              |  open year (h2)
| +---------------------------------+ |
| | №12, 2026                       | |  IssueRow  (id="2026-12")
| | uk +-----+ Ще без статей        | |  VariantCell: no articles yet
| |    |thumb| [Завантажити статті] | |
| |    +-----+ [Замінити обкладинку]| |
| |            [Видалити]           | |
| | ru  Немає версії    [ + Додати ] | |  VariantCell: no variant
| +---------------------------------+ |
| +---------------------------------+ |
| | №11, 2026                       | |
| | uk +-----+ Ще без статей  …     | |
| | ru +-----+ Опубліковано,        | |  VariantCell: published
| |    |thumb| 78 статей            | |  (no delete)
| |    +-----+ [Замінити статті]    | |
| |            [Замінити обкладинку]| |
| +---------------------------------+ |
| | №7–8, 2026  (sits at №8)  …     | |
|                                     |
| ▸ 2025                              |  closed years: links ?year=YYYY,
| ▸ 2024                              |  Covers not loaded
| ▸ 2023 …                            |
+-------------------------------------+
≥ 768 px: the two VariantCells sit side by side in a row; thumbnails 80 px wide.
```

```text
SCR-01 empty — 375 px                 SCR-01 success — 375 px
+-----------------------------+       +-----------------------------+
| Номери                      |       | Номери     [ + Створити ]    |
|                             |       | +-------------------------+ |
| Номерів ще немає.           |       | | Створено №11, 2026      | |  Alert (default; destructive
| [ + Створити номер ]        |       | +-------------------------+ |  for refused / gone)
+-----------------------------+       | ▾ 2026                      |
                                      |   … №11, 2026 row in view … |  anchored at #2026-11
                                      +-----------------------------+
```

Notes:
- The variant cells always come in the order `uk`, `ru` with the language named («укр.» / «рос.»), so a single-language Issue looks complete, never half-empty (AC-05).
- «Видалити» is a link to SCR-05, never an immediate delete.
- A year heading is a plain link, not a client accordion: the page stays server-rendered, and a closed year costs no Cover requests (AC-07, spec §6 list p95 ≤ 1 s with 600 Issues).

### SCR-02 — Create Issue form

Address: `/admin/issues/new`. `requireAdminPage` first. A client form on `AdminForm`, sent with `fetch` to `POST /admin/api/issues` (multipart). The chosen pictures live in the page (React state), not in the form's draft.

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | h1 «Новий номер». «Рік» (`Input`, numeric, prefilled with the current year), «Номер» (`Input`, text, hint «11 або 7–8 для подвійного»), «Мовні версії»: two checkboxes «Українська» and «Російська», none ticked. Ticking one shows its `CoverPicker`. «Створити» and «Скасувати» (→ SCR-01). AC-01; ux-flows US-01 | `AdminForm`, `Label`, `Input`, native checkbox + `Label`, `CoverPicker` (NEW), `Button` | wireframe «SCR-02 default» |
| picture chosen | A picture is chosen in a `CoverPicker`: a preview, the file's size and pixel size, «Змінити» / «Прибрати». The browser checks type by content (magic bytes), size and pixel size at once and shows a reason before sending; the server stays the judge (sad.md §4). AC-03 | `CoverPicker` (NEW) | wireframe «SCR-02 default» (uk picked) |
| pending | After «Створити»: the button shows «Створення…» and is disabled with every field, so a double click sends once (AC-04). Processing may take up to 5 s (spec §6) | `Button` (disabled), `AdminForm` | — (button text only) |
| validation — fields | `createIssue` 400 `details.fields`. Each wrong field gets its message under it, linked by `aria-describedby`, and a `destructive` `Alert` at the top lists them: «Рік — від 2002 до 2027», «Номер — ціле від 1 до 24 або два послідовні, напр. 7–8», «Оберіть хоча б одну мовну версію». Everything entered and every chosen picture stays. AC-02; flow 1 «a field or a picture breaks its rule» | `Alert` (destructive), `Input` (`aria-invalid`), `Label` | wireframe «SCR-02 validation» |
| validation — picture | `createIssue` 400 `details.covers` (or the browser pre-check). The rejected picture's `CoverPicker` shows the reason and is emptied for a new choice: «Не JPEG, PNG чи WebP», «Файл не читається», «Більше 10 МБ», «Довша сторона менше 600 px», «Довша сторона більше 6 000 px», «Оберіть обкладинку» (`cover_required`). The other picture and the fields stay. Field and picture errors can show together. AC-02, AC-03 | `CoverPicker` (NEW), `Alert` (destructive) | wireframe «SCR-02 validation» |
| conflict | `createIssue` 409 `issue_exists`. A `destructive` `Alert`: «Номер №7–8, 2026 вже існує» (the `holder_key`) with «Відкрити його» → SCR-01 `?year=2026#2026-07-08`. Nothing is created; the form stays as entered, but its pictures are used nowhere: the Admin chooses them again in the existing Issue (AC-04). Flow 1 «held» / «taken meanwhile» | `Alert` (destructive), `Button` (`variant="link"`, `asChild`) | wireframe «SCR-02 validation» (same place) |
| error | `createIssue` 500, `details.body = body_too_large` (400), or the request fails on the network: a `destructive` `Alert` «Не вдалося зберегти. Спробуйте ще раз.» (for a too-large body: «Файли завеликі»). The form and the pictures stay. Contract `InternalError`, `IssueInvalid` | `Alert` (destructive) | — |
| session ended | `createIssue` 401: `AdminForm` keeps year, number and the ticked languages in `sessionStorage`, drops the pictures and goes to SCR-08 (expired). After signing in the same form is refilled once, with `Alert` «Сесія завершилася, нічого не збережено. Перевірте дані й надішліть ще раз.» + «Файл (наприклад, обкладинку) оберіть знову.», and the ticked languages' `CoverPicker`s are empty. AC-13; Cross-cutting | `AdminForm`, `Alert` | admin-login screens SCR-03 «form session-ended» |
| success | `createIssue` 201 → SCR-01 `success` anchored at the new Issue | — (SCR-01) | SCR-01 success |
| redirect | No valid session when the page is opened → SCR-08. AC-12 | — | — |
| empty | N/A: a form with no data to list | — | — |
| loading | N/A: server-rendered page; the only wait is `pending` | — | — |

```text
SCR-02 default — 375 px (one column at every width; max-w-md)
+-------------------------------------+
| ← Номери                            |  Button variant="link"
| Новий номер                         |  h1
|                                     |
| Рік                                 |  Label
| [ 2026            ]                 |  Input (inputmode="numeric")
| Номер                               |
| [ 11              ]                 |  Input
| 11 або 7–8 для подвійного           |  hint
|                                     |
| Мовні версії                        |  fieldset legend
| [x] Українська                      |
|     +---------+  cover-uk.jpg       |  CoverPicker: preview,
|     | preview |  2,4 МБ · 1800×2500 |  size, pixels
|     +---------+  [Змінити][Прибрати]|
| [ ] Російська                       |  unticked: no picker
|                                     |
| [ Створити ]   [ Скасувати ]        |  Button default / ghost
+-------------------------------------+
```

```text
SCR-02 validation — 375 px
+-------------------------------------+
| Новий номер                         |
| +---------------------------------+ |
| | ! Перевірте форму:              | |  Alert destructive
| |   · Номер — ціле від 1 до 24    | |  (role="alert", focus moves here)
| |     або два послідовні, 7–8     | |
| |   · Обкладинка (укр.) — довша   | |
| |     сторона менше 600 px        | |
| +---------------------------------+ |
| Рік   [ 2026 ]                      |
| Номер [ 25   ]  ← aria-invalid      |
| ! Ціле від 1 до 24 або 7–8          |  field message
| [x] Українська                      |
|     [ Обрати файл ]                 |  CoverPicker emptied
|     ! Довша сторона менше 600 px    |  with its reason
| [x] Російська                       |
|     +---------+ cover-ru.png  …     |  the good picture stays
|                                     |
| [ Створити ]   [ Скасувати ]        |
+-------------------------------------+
conflict: the Alert reads «Номер №7–8, 2026 вже існує. [Відкрити його]»
```

### SCR-03 — Add variant form

Address: `/admin/issues/<key>/<lang>/add`, e.g. `/admin/issues/2026-11/uk/add`. `requireAdminPage` first. A client form on `AdminForm`, sent to `POST /admin/api/issues/{key}/variants/{language}`.

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | The Issue exists and has no variant in this language. h1 «№11, 2026 — українська версія», one `CoverPicker`, «Додати» and «Скасувати» (→ SCR-01 at the Issue). AC-05; ux-flows US-02 | `AdminForm`, `CoverPicker` (NEW), `Button` | wireframe «SCR-03 / SCR-04» |
| pending | «Додавання…», disabled. AC-06 (double send) | `Button` | — |
| validation — picture | `addVariant` 400 `details.covers` or the browser pre-check: the reason in the `CoverPicker` and again as a destructive `Alert` at the top of the form, where focus lands (so it is announced), nothing added. AC-03; flow 4 «breaks a Cover rule» | `CoverPicker` (NEW), `Alert` (destructive) | wireframe «SCR-02 validation» (picker part) |
| conflict | `addVariant` 409 `language_taken` (a variant was added meanwhile, e.g. in another tab), **or** the page is opened when the language already has a variant. A `destructive` `Alert` «У номера може бути лише одна українська версія» with «Замінити її обкладинку» → SCR-04 for that variant. No `CoverPicker` when opened in this state. AC-06; flow 4 | `Alert` (destructive), `Button` (`variant="link"`) | — |
| error — Issue gone | `addVariant` 404 (deleted in another tab) → SCR-01 `error` «Цього номера вже немає». Opening the page for a key that does not parse or an Issue that does not exist → the Admin «page not found» (admin-login screens SCR-04). Flow 4 «Issue no longer exists» | — (SCR-01 / admin not-found) | — |
| error | `addVariant` 500 or network failure: `Alert` «Не вдалося зберегти. Спробуйте ще раз.», the picture stays | `Alert` (destructive) | — |
| session ended | 401 → SCR-08; after signing in the same form, `form.restored` + `form.chooseFileAgain`, the picker empty. AC-13 | `AdminForm`, `Alert` | admin-login screens SCR-03 |
| success | 201 → SCR-01 `success` at the Issue, both cells shown, the other one unchanged. AC-05 | — (SCR-01) | SCR-01 success |
| empty | N/A: a form for one picture | — | — |
| loading | N/A: server-rendered; the only wait is `pending` | — | — |

### SCR-04 — Replace Cover form

Address: `/admin/issues/<key>/<lang>/cover`. `requireAdminPage` first. The page resolves the variant id on the server and the client form sends to `PUT /admin/api/variants/{variantId}/cover`, so a stale tab never touches a recreated variant.

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | The variant exists, published or not. h1 «№11, 2026 — російська версія», «Зараз:» with the current Cover (`/admin/covers/<id>/thumb`) and its state («Опубліковано, 78 статей» / «Ще без статей»), «Нова обкладинка» `CoverPicker`, «Замінити» and «Скасувати». For a published variant a note: «Читачі побачать нову обкладинку протягом хвилини». AC-08; ux-flows US-04 | `AdminForm`, `CoverPicker` (NEW), `Button` | wireframe «SCR-03 / SCR-04» |
| pending | «Заміна…», disabled | `Button` | — |
| validation — picture | `replaceCover` 400 or the browser pre-check: the reason in the `CoverPicker` and again as a destructive `Alert` at the top of the form, where focus lands (so it is announced); «Зараз:» still shows the current Cover — it stays. AC-03; flow 3 «breaks a rule» | `CoverPicker` (NEW), `Alert` (destructive) | — |
| error — variant gone | `replaceCover` 404 → SCR-01 `error` «Цієї версії вже немає». Opening the page for a missing variant → Admin «page not found». Flow 3 «deleted meanwhile» | — (SCR-01) | — |
| error | 500 or network failure: `Alert` «Не вдалося зберегти…», the current Cover stays | `Alert` (destructive) | — |
| session ended | 401 → SCR-08 → same form refilled, `form.restored` + `form.chooseFileAgain`. AC-13 | `AdminForm`, `Alert` | admin-login screens SCR-03 |
| success | 200 → SCR-01 `success` «Обкладинку замінено», the row shows the new thumbnail, state and articles unchanged. AC-08 | — (SCR-01) | SCR-01 success |
| empty | N/A: a form for one picture | — | — |
| loading | N/A: server-rendered; the only wait is `pending` | — | — |

```text
SCR-03 / SCR-04 — 375 px (SCR-03 has no «Зараз:» block)
+-------------------------------------+
| ← Номери                            |
| №11, 2026 — російська версія        |  h1
|                                     |
| Зараз:  +-------+                   |  SCR-04 only: current Cover
|         | thumb |  Опубліковано,    |  and its state
|         +-------+  78 статей        |
| Читачі побачать нову обкладинку     |  published only
| протягом хвилини.                   |
|                                     |
| Нова обкладинка                     |  Label
| +---------+  cover.jpg              |  CoverPicker
| | preview |  3,1 МБ · 2000×2800     |
| +---------+  [Змінити][Прибрати]    |
| JPEG, PNG або WebP, до 10 МБ,       |  rules hint
| довша сторона 600–6 000 px          |
|                                     |
| [ Замінити ]   [ Скасувати ]        |  SCR-03: [ Додати ]
+-------------------------------------+
```

### SCR-05 — Delete confirmation

Address: `/admin/issues/<key>/<lang>/delete`. `requireAdminPage` first. A **page of its own** (not a dialog) — sad.md §5 left the presentation to `screens` (ux-flows design input). The page works without JavaScript, fits 375 px with no overlay, needs no new dialog primitive, and «back» in the browser is a cancel. The form is an `AdminForm` around the `deleteVariant(variantId, lastVariant)` server action — `lastVariant` is a hidden field carrying which question the page asked (the whole Issue or this variant only), so the server can refuse when that no longer holds (review 2026-11-29 F12).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default — the only variant | The variant has no published articles and is the Issue's last one. h1 «Видалити №12, 2026?», a `destructive` `Alert`: «Це остання версія номера — номер буде видалено разом з нею та її обкладинкою. Рік і номер звільняться.», «Так, видалити номер» (`variant="default"` styled destructive) and «Скасувати» (→ SCR-01 at the Issue). AC-09 | `AdminForm`, `Alert` (destructive), `Button` | wireframe «SCR-05» |
| default — one of two | The Issue keeps another variant (published or not). h1 «Видалити українську версію №11, 2026?», text «Буде видалено лише цю версію та її обкладинку. Російська версія не зміниться.», «Так, видалити версію» and «Скасувати». AC-09 | `AdminForm`, `Button` | wireframe «SCR-05» (variant text) |
| pending | «Видалення…», both buttons disabled | `Button` | — |
| refused — published | `DeleteVariantResult` `conflict / variant_published` (published or being published meanwhile) → SCR-01 `error` with the refusal. Opening this page for a published variant renders the refusal in place of the question, with only «До номерів» — the list never links here for it. AC-10; flow 2 «the variant is published» | `Alert` (destructive), `Button` | — |
| conflict — changed meanwhile | `DeleteVariantResult` `conflict / issue_changed`: another tab added or deleted a variant, so the question the Admin confirmed no longer holds; nothing was deleted. The same page refreshes with a `destructive` `Alert` «Поки ви підтверджували, номер змінився в іншій вкладці. Нічого не видалено — перевірте питання ще раз.» above the **current** question («Так, видалити номер» ↔ «Так, видалити версію»), which can be confirmed. AC-09; flow 2 «the Issue changed meanwhile» | `AdminForm`, `Alert` (destructive), `Button` | — |
| error — gone | `not_found` (deleted in another tab) → SCR-01 `error` «Цієї версії вже немає». Opening the page for a missing variant → Admin «page not found». Flow 2 «already gone» | — (SCR-01) | — |
| session ended | `SESSION_ENDED` → SCR-08 (expired); after signing in the Admin is back at this page, and nothing was deleted. Ux-flows US-05; AC-12 | `AdminForm` | — |
| success | `ok` → SCR-01 `success`: «Видалено №12, 2026» (`issueDeleted: true`) or «Видалено українську версію №11, 2026». AC-09 | — (SCR-01) | SCR-01 success |
| cancel | «Скасувати» → SCR-01 at the Issue, nothing changed. AC-09 | `Button` (`variant="ghost"`, `asChild`) | — |
| empty | N/A: a confirmation with no list | — | — |
| loading | N/A: server-rendered; the only wait is `pending` | — | — |

```text
SCR-05 — the only variant — 375 px
+-------------------------------------+
| ← Номери                            |
| Видалити №12, 2026?                 |  h1
| +---------------------------------+ |
| | ! Це остання версія номера —    | |  Alert destructive
| |   номер буде видалено разом з   | |
| |   нею та її обкладинкою. Рік і  | |
| |   номер звільняться.            | |
| +---------------------------------+ |
|  +-------+                          |  the Cover thumbnail being
|  | thumb |  укр. · Ще без статей    |  deleted, for recognition
|  +-------+                          |
|                                     |
| [ Так, видалити номер ]             |  Button (destructive look)
| [ Скасувати ]                       |  Button ghost
+-------------------------------------+
one of two: h1 «Видалити українську версію №11, 2026?», plain text instead of the
Alert, the button «Так, видалити версію».
```

### SCR-06 — Article upload and preview

Owned by article-search (its AC-10, AC-14, AC-15). This feature only links to it from SCR-01 («Завантажити статті» / «Замінити статті», by variant) and relies on its publish refusing a deleted variant's preview: «Цієї версії вже немає — жодна стаття не стала публічною» (AC-10b, ADR-0006). Its states are article-search's `screens`.

### SCR-07 — Admin area start page

Owned by admin-login (its screens SCR-02). **Change by this feature:** under the h1 a link «Номери» → SCR-01 (`Button` `variant="link"`, `asChild`, `next/link`). No other change; the page still has no empty or loading state.

### SCR-08 — Admin sign-in page

Owned by admin-login (its screens SCR-01), unchanged. This feature relies on its «session expired» state (`expired=1`) and the `next` return to the form, after which `AdminForm` refills the typed fields and asks for the pictures again (AC-13).

### SCR-09 — Public pages showing a variant

Owned by cover-archive (its SCR-01, SCR-02) and article-search. No change: they show only Published variants (AC-11), and a replaced Cover reaches them within 60 s at the same address (AC-08).

### SCR-10 — Public «page not found»

Owned by cover-archive (its SCR-03) and article-search. No change: an unpublished variant's addresses land here exactly as a never-existing Issue (AC-11).

## New components

| Component | Why no existing primitive fits | Registered in design-system |
|---|---|---|
| `IssueRow` (`src/app/admin/issues/_components/`) | One Issue in the list: the «№11, 2026» label and its two language cells, with the `id` anchor the actions return to. Repeated per Issue and per year; `IssueTile` is a public, next-intl link tile with one Cover and cannot carry Admin actions (SCR-01) | pending — `docs/design-system.md` does not exist yet |
| `VariantCell` (`src/app/admin/issues/_components/`) | One language of one Issue in one of three states — «no variant», «no articles yet», «published, N articles» — each with its own actions and the thumbnail box with its missing-file fallback (AC-07). No primitive renders a state-dependent set of actions | built (T16) |
| `CoverPicker` (`src/app/admin/issues/_components/`, client) | A file field that keeps the chosen picture in React state across refusals (sad.md §4), shows a preview with size and pixel size, pre-checks type by content, 10 MB and 600–6 000 px in the browser, and shows a reason per picture (AC-02, AC-03). `Input type="file"` alone cannot keep a file across a re-render, preview it or explain a rejection. Used on SCR-02 (×2), SCR-03, SCR-04 | built — `src/app/admin/issues/_components/cover-picker.tsx` (T15) |

**Changed components** (existing, behaviour changed by this feature — no new primitive):

| Component | Change | Screens |
|---|---|---|
| `AdminForm` (`src/app/admin/_components/admin-form.tsx`) | It learns to send to an upload route with `fetch` and treat a 401 as `session_ended` (sad.md §4, §5); it maps a 400 `details` onto fields and pictures, and keeps the pictures of a `CoverPicker` across every refusal except `session_ended`. Its draft still never holds a file | SCR-02, SCR-03, SCR-04 (fetch); SCR-05 (server action, unchanged) |
| Admin start page (`src/app/admin/page.tsx`) | Gains the «Номери» link | SCR-07 |
