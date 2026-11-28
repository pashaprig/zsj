---
status: draft            # draft | approved
feature_size: "S"
tool: "code"
updated_at: "2026-11-28"
---

# Screens — admin-login

> The canonical **screen manifest** — every screen in every state — produced by `screens` (between
> `api` and `tasks`) and read by `tasks` (each `ui` task cites SCR ids + states), `implement`
> (builds the screen to the declared states) and `review` (the built screen must match this).
> Downstream stages reference **only this manifest** — never the raw Figma / `.pen` file.

## Source

- **Tool:** code. `docs/design-system.md` does not exist yet because the owner builds the design canon last, for all features together. This run therefore uses `code` mode by default, not as a fallback. The design canon must later confirm or restyle these wireframes.
- **File:** inline wireframes below, desktop-first (ux-flows Platform decisions). SCR-01 is drawn at 360 px because the sign-in page and «Вийти» must work on a phone without sideways scrolling.
- **Component inventory used:** the canon does not exist yet, so the inventory is what the repo has today. `src/components/ui/button.tsx` (`Button`, variants `default` / `secondary` / `outline` / `ghost` / `link`, sizes `sm` / `default` / `lg`, `asChild`) and the tokens in `src/app/globals.css` are usable in the Admin area. The public composed components (`SiteHeader`, `LanguageSwitcher`, `Link` from `@/i18n/navigation`) are **not**: they depend on next-intl and carry the language switch, and the Admin area is Ukrainian-only and outside next-intl (ADR-0006, ux-flows Platform decisions). Admin links use `next/link`.
- **State sources:** spec §5 AC-01…AC-11 (AC-12 is the `cli` surface, see below), sad.md §6 flows 1–6 and 8 (`alt` / `else` branches), sad.md §4 choices 3 and 5, issue-create AC-13. The only contract is [contracts/cli.md](contracts/cli.md), which belongs to the `cli` surface. The web surface has no HTTP API (sad.md §4), so no contract error response maps to a screen state. Refused Admin actions (fixed `session_ended` / 401, AC-05) have **no screen**. Their only UI effect is SCR-03 «form session-ended».
- **Out of scope here:** the password command (`npm run admin:password`, AC-12) is a terminal tool, not a screen. Its prompts, refusals and exit codes are fully specified in [contracts/cli.md](contracts/cli.md) §Outcomes O-1…O-6.
- **Strings:** every Admin area string lives in `src/app/admin/_lib/strings.ts`, Ukrainian only (CLAUDE.md i18n exception). The spec fixes three strings verbatim: «Введіть пароль», «Неправильний пароль», «Вийти». The other wording below is indicative; the meaning is the contract.

## Screens

### SCR-01 — Sign-in page

Address: `/admin/sign-in?next=<Admin area path>`. Guarded Admin pages redirect to it and carry the requested path. The page validates `next`, and any target outside the Admin area becomes `/admin` (AC-01, sad.md §4 UI architecture). It is a full page, never a dialog over an Admin page, and nothing of the requested page loads behind it (AC-04). Every Visitor sees the same page for every Admin area address, whether the address exists or not. Shell: the plain brand line «ЗСЖ · Адмінка» (text, not a link). There is no `AdminSessionBar`, no language switch and no `SiteHeader`. `noindex`, `no-store`, no framing (sad.md §8).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | Any Admin area address opened without a valid Admin session: no cookie, unknown token, signed out with «Вийти» (AC-10), or a session from an older stored password value after a restart (AC-11, shown "as signed out", without a note). Heading «Вхід в адмінку», one field labelled «Пароль» (`type=password`, `autocomplete=current-password`, autofocus), button «Увійти», hidden validated `next`. No username field and no «forgot password» link (spec §3). AC-04, AC-10, AC-11; sad.md §6 flow 3 «no cookie, unknown token, signed out, older stored value», flow 4, flow 5 | `Input` (NEW, shadcn), `Label` (NEW, shadcn), `Button` | wireframe «SCR-01 default» below |
| validation | An empty field is submitted. The message «Введіть пароль» appears under the field (`aria-describedby`, `role="alert"`) and the field is marked invalid. **Not counted as an attempt**, also during a pause. AC-02, AC-07 counting rules; flow 1 «empty password», flow 6 «empty submission» | `Input`, `Label`, `Button` | wireframe «SCR-01 validation / error» below |
| error | A wrong password, outside a pause, attempts 1–4 in the rolling window. The message «Неправильний пароль» appears under the field with no hint about what was wrong. The field is **emptied**: the server never sends the password back. Focus returns to the field. AC-02; flow 1 «wrong password», flow 6 loop | `Input`, `Label`, `Button` | wireframe «SCR-01 validation / error» below |
| error + pause-started | The 5th wrong attempt from one address key within 15 minutes. «Неправильний пароль» under the field, plus an `Alert`: «Вхід з цієї адреси призупинено на 15 хвилин.» The form stays enabled. AC-07; flow 6 «5th wrong password» | `Input`, `Label`, `Button`, `Alert` (NEW, shadcn) | wireframe «SCR-01 pause-started / paused» below |
| paused | Any non-empty submission from a paused address key, even with the correct password. The password is not checked, the attempt is not counted and the pause is not extended. An `Alert` shows: «Забагато спроб. Спробуйте через N хвилин.» N is the minutes left, rounded up, in the Ukrainian plural (хвилину / хвилини / хвилин; `Intl.PluralRules('uk')`, since the Admin area is outside next-intl). The field is emptied and the form stays enabled. There is no live countdown, because the page is server-rendered. Other addresses are unaffected. AC-07; flow 1 «address paused», flow 6 «correct password during the pause» | `Input`, `Label`, `Button`, `Alert` | wireframe «SCR-01 pause-started / paused» below |
| session-expired | The guard redirects here because the session is older than 7 days from sign-in (however recently it was used), or because `AdminForm` got `session_ended` (SCR-03 «form session-ended»). An `Alert` above the form shows «Сесія завершилася. Увійдіть знову.» The requested page or form address is kept in `next`. AC-09; flow 3 «signed in more than 7 days ago», flow 2 «signed in more than 7 days ago» | `Input`, `Label`, `Button`, `Alert` | wireframe «SCR-01 session-expired» below |
| unavailable | The auth configuration is unavailable: the stored password value or the session secret is missing, unreadable, or shorter than 32 characters. This also shows when an existing session is presented. An `Alert` (`destructive`) shows «Вхід тимчасово недоступний.» The field and the button are **disabled**, so no password is accepted, and no built-in value is ever substituted. The public site is unaffected (SCR-05). AC-03; flow 1 «auth configuration unavailable», flow 3 same branch, flow 5 «a value is missing or unreadable» | `Input` (disabled), `Label`, `Button` (disabled), `Alert` (`destructive`) | wireframe «SCR-01 unavailable» below |
| pending | From submit until the sign-in action answers: the button reads «Вхід…» and is disabled, and the field is read-only (`useFormStatus`). This stops a double click from sending the same wrong password twice, which would use up two of the 5 attempts. The answer arrives within the 1 s sign-in p95. sad.md §4 UI architecture (the sign-in form is a client component), AC-07 counting, spec §6 sign-in latency | `Input`, `Label`, `Button` (disabled) | wireframe «SCR-01 pending» below |
| success | The correct password, outside a pause, with the configuration available. There is no UI of its own: the page sets the cookie and redirects to the remembered Admin area page (**SCR-03**, or **SCR-04** when that address does not exist). When nothing was remembered, or the target was outside the Admin area, it redirects to **SCR-02**. The address key's count is cleared. AC-01, AC-04; flow 1 «correct password» | — | — (no UI) |
| redirect | A signed-in Admin with a valid session opens `/admin/sign-in`: the page redirects to **SCR-02** and does not show the form. ux-flows Flow US-02 | — | — (no UI) |
| empty | N/A: the page shows no data, so it has nothing to be empty of | — | — |

```text
SCR-01 default — 360 px (on a desktop: the same column, max ~24 rem, centred)
+------------------------------------+
| ЗСЖ · Адмінка                      |  plain text; no language switch,
+------------------------------------+  no SiteHeader, no session bar
|                                    |
| Вхід в адмінку                     |  h1
|                                    |
| Пароль                             |  Label
| [________________________________] |  Input type=password, autofocus,
|                                    |  autocomplete=current-password
| [            Увійти              ] |  Button type=submit, full width
|                                    |
+------------------------------------+
hidden: next=/admin/issues  (validated; outside /admin → /admin)
```

```text
SCR-01 validation / error — the message sits between the field and the button
| Пароль                             |
| [________________________________] |  Input aria-invalid, emptied
| Неправильний пароль                |  destructive text, role=alert
| [            Увійти              ] |      (validation: «Введіть пароль»)
```

```text
SCR-01 pause-started (5th wrong attempt) / paused
| Вхід в адмінку                     |
| +--------------------------------+ |
| | ! Вхід з цієї адреси           | |  Alert — pause-started
| |   призупинено на 15 хвилин.    | |
| +--------------------------------+ |  paused instead shows:
| Пароль                             |  «Забагато спроб. Спробуйте
| [________________________________] |   через 12 хвилин.»
| Неправильний пароль                |  ← pause-started only
| [            Увійти              ] |  form stays enabled
```

```text
SCR-01 session-expired
| Вхід в адмінку                     |
| +--------------------------------+ |
| | Сесія завершилася.             | |  Alert (default variant)
| | Увійдіть знову.                | |
| +--------------------------------+ |
| Пароль                             |
| [________________________________] |
| [            Увійти              ] |
hidden: next=<the page or form address>
```

```text
SCR-01 unavailable
| Вхід в адмінку                     |
| +--------------------------------+ |
| | ! Вхід тимчасово недоступний.  | |  Alert destructive
| +--------------------------------+ |
| Пароль                             |
| [░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░] |  Input disabled
| [░░░░░░░░░░░ Увійти ░░░░░░░░░░░░░] |  Button disabled
```

```text
SCR-01 pending
| Пароль                             |
| [••••••••••••••                  ] |  read-only while pending
| [░░░░░░░░░░░ Вхід… ░░░░░░░░░░░░░░] |  Button disabled
```

Notes:
- **Message priority:** at most one `Alert` and one field message are shown. unavailable > paused > session-expired note. The note is dropped after the first submit.
- **Accessibility:** the field always has a visible label. Messages are announced (`role="alert"`). After an error, focus returns to the field. The page title is «Вхід — Адмінка ЗСЖ».
- **Cross-site sign-in** (a form on another site posting to the sign-in action) is refused by `requireSameOrigin()` and has no screen (spec §6.1, sad.md §8).

### SCR-02 — Admin area start page

Address: `/admin`. `requireAdminPage('/admin')` runs first (ADR-0002). It is rendered fresh for each request, with `noindex`, `no-store` and no framing. The entry links to content screens (Issues, articles) are added by issue-create and article-search. At this step the page contains only its heading.

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | A valid Admin session: after sign-in with nothing remembered or with a target outside the Admin area, after a signed-in Admin opens the sign-in address, or from the «На стартову адмінки» link on SCR-04. `AdminSessionBar` shows «Ви увійшли · [Вийти]», under it the h1 «Адмінка ЗСЖ». AC-01, AC-08, AC-10; flow 1 «correct password» (start page), flow 3 «valid session» | `AdminSessionBar` (NEW), `Button` | wireframe «SCR-02 default» below |
| redirect | No valid session (none, expired, or auth unavailable): the guard redirects to **SCR-01** with the matching state (default / session-expired / unavailable) and `next=/admin`. Nothing of this page renders. AC-03, AC-04, AC-09; flow 3 refusal branches | — (SCR-01) | SCR-01 wireframes |
| empty | N/A: the page shows no data. Its section links are added by later features, which own their own empty states | — | — |
| loading | N/A: it is rendered on the server per request, with no client-side data fetching (sad.md §4 UI architecture) | — | — |

```text
SCR-02 default — desktop (max-w-5xl shell from src/app/admin/layout.tsx)
+--------------------------------------------------------------+
| ЗСЖ · Адмінка                          Ви увійшли  [ Вийти ]  |  AdminSessionBar
+--------------------------------------------------------------+
|                                                              |
| Адмінка ЗСЖ                                                  |  h1
|                                                              |
| (section links — added by issue-create, article-search)      |
|                                                              |
+--------------------------------------------------------------+

360 px: «ЗСЖ · Адмінка» stays left, and «Ви увійшли [Вийти]» stays right on the
same line. If it does not fit, «Ви увійшли» is visually hidden (kept for
screen readers) and «Вийти» stays visible. No sideways scrolling.
```

Notes:
- **«Вийти»** is a `<form action={signOut}>` with a `Button` (`variant="outline"`, `size="sm"`), which works without JavaScript. On success it goes to **SCR-01 default** (flow 4). A sign-out from another site's page is refused by `requireSameOrigin()` and changes nothing, so it has no screen (flow 4 first branch). No pending state: a double click on «Вийти» is harmless, unlike on sign-in.
- **`AdminSessionBar` is display only.** The guard is `requireAdminPage` in each page, not the layout (ADR-0002). The bar appears on SCR-02, SCR-03 and SCR-04, never on SCR-01.

### SCR-03 — Requested Admin area page

Any other Admin area page, for example the list of Issues or the form to create one. Its content and its own states are **owned by issue-create and article-search**. This feature defines only what happens around the Admin session: the guard, the shell, and `AdminForm` for every form that writes (sad.md §5 contract table).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | A valid Admin session (less than 7 days since sign-in, not signed out, stored value unchanged). The page opens without asking for the password, inside the Admin shell with `AdminSessionBar`, and its content is the owning feature's. A form that writes is built on `AdminForm`. AC-01, AC-08; flow 3 «valid session», «existing Admin area page» | `AdminSessionBar` (NEW), `AdminForm` (NEW) + the owning feature's components | wireframe «SCR-03 default» below |
| redirect | No valid session when the page is opened (none, signed out, older stored value, expired, auth unavailable): the guard redirects to **SCR-01**, in the default / session-expired / unavailable state, with `next=<this path>`. **None of the page's content** renders or reaches the browser. AC-03, AC-04, AC-09, AC-10, AC-11; flow 3 refusal branches, flow 4 «copy of that token», flow 5 | — (SCR-01) | SCR-01 wireframes |
| form session-ended | An `AdminForm` is sent and the action answers with the fixed `session_ended` (expired, signed out elsewhere, older stored value). Nothing was saved or kept on the server. `AdminForm` saves the typed fields (no files) to the tab's `sessionStorage`, keyed by the form's address, and navigates to **SCR-01 session-expired** with `next=<form address>`. No UI of its own beyond that navigation. AC-05, AC-09; flow 2 «signed in more than 7 days ago»; sad.md §4 choice 3 | `AdminForm` | — (navigates to SCR-01) |
| form restored | The first render of that form address after a successful sign-in, in the same tab, with a saved draft. The fields are refilled from the draft and the draft is then deleted. **File fields stay empty**. An `Alert` above the form says: «Сесія завершилася, нічого не збережено. Перевірте дані й надішліть ще раз.» When the form has a file field, it adds: «Файл (наприклад, обкладинку) оберіть знову.» The Admin sends the form again themselves; there is no automatic resend. AC-09; issue-create AC-13; flow 2 «the same form refilled» | `AdminForm`, `Alert` | wireframe «SCR-03 form restored» below |
| error / empty / loading | N/A here: the page's own data states are owned by the feature that builds it (issue-create, article-search). This feature's error paths are the redirect and form rows above | — | — |

```text
SCR-03 default — desktop (content owned by issue-create / article-search)
+--------------------------------------------------------------+
| ЗСЖ · Адмінка                          Ви увійшли  [ Вийти ]  |  AdminSessionBar
+--------------------------------------------------------------+
| <the owning feature's page — e.g. the list of Issues,        |
|  or a form built on AdminForm>                               |
+--------------------------------------------------------------+
```

```text
SCR-03 form restored — desktop (example: issue-create's «new Issue» form)
+--------------------------------------------------------------+
| ЗСЖ · Адмінка                          Ви увійшли  [ Вийти ]  |
+--------------------------------------------------------------+
| Новий номер                                                  |  owned by issue-create
| +----------------------------------------------------------+ |
| | Сесія завершилася, нічого не збережено. Перевірте дані й  | |  Alert (AdminForm)
| | надішліть ще раз. Файл (наприклад, обкладинку) оберіть    | |  2nd sentence only
| | знову.                                                    | |  with a file field
| +----------------------------------------------------------+ |
| Рік          [ 2026 ]                                        |  refilled
| Номер        [ 12   ]                                        |  refilled
| Мови         [x] uk  [x] ru                                  |  refilled
| Обкладинка   [ Оберіть файл ]  файл не обрано                |  empty — choose again
|                                                              |
| [ Створити ]                                                 |
+--------------------------------------------------------------+
```

Notes:
- **Draft lifetime:** the draft lives only in that tab's `sessionStorage`. It is lost when the tab closes and is never sent to the server before the Admin resends the form. It contains no password and no file (sad.md §4 choice 3, glossary «Form draft»).
- **A route handler** refused by `requireAdminAction()` answers `401 { error: { code: "unauthorized", … } }` and has no screen (sad.md §5 contract table).

### SCR-04 — Admin area «page not found»

`src/app/admin/not-found.tsx`, reached through `src/app/admin/[...missing]/page.tsx`, which calls the guard **first** (sad.md §5). Only a signed-in Admin ever sees it. A Visitor at the same address gets SCR-01 like every other Admin address (AC-04).

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | A valid Admin session and an Admin area address that does not exist: opened directly, or right after sign-in when that address was remembered. HTTP 404, `AdminSessionBar`, h1 «Сторінку не знайдено», muted line «Такої сторінки в адмінці немає.», and the button-link «На стартову адмінки» to `/admin` (SCR-02). Nothing from the address is echoed. AC-04; flow 3 «the address does not exist»; ux-flows Flow US-04 | `AdminSessionBar` (NEW), `Button` (`asChild`) + `next/link` | wireframe «SCR-04 default» below |
| redirect | No valid session: **SCR-01**, the same page as for an existing address, so a Visitor cannot learn which Admin addresses exist. AC-04; flow 3 refusal branches | — (SCR-01) | SCR-01 wireframes |
| error / empty / loading | N/A: this screen *is* the not-found error of the Admin area. It reads no data, so it has nothing to be empty of and nothing to load | — | — |

```text
SCR-04 default — desktop, HTTP 404
+--------------------------------------------------------------+
| ЗСЖ · Адмінка                          Ви увійшли  [ Вийти ]  |  AdminSessionBar
+--------------------------------------------------------------+
| Сторінку не знайдено                                         |  h1
| Такої сторінки в адмінці немає.                              |  muted text
|                                                              |
| [ На стартову адмінки ]                                      |  Button asChild → /admin
+--------------------------------------------------------------+
```

### SCR-05 — Public site page

Every page of the public site, in Ukrainian at the root or Russian under `/ru`: archive, Issue page, article, search, info pages. Their screens and states are **owned by cover-archive** ([its screens.md](../cover-archive/screens.md) SCR-01, SCR-02) **and article-search**. This feature adds no state. It only sets the invariants below.

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default (invariant) | Any public page in either language: **no link to the Admin area and no password field** anywhere, including the header, footer and info pages. This is checked by a test over the public pages, not by a request flow. AC-06; flow 8; sad.md §6 AC-06 note | owning features' components (`SiteHeader`, …) — unchanged | cover-archive screens.md |
| auth unavailable (invariant) | The auth configuration is unavailable (SCR-01 unavailable): every public page still starts and works as usual. AC-03; flow 5 «public site starts and works as usual» | unchanged | cover-archive screens.md |
| other states | N/A: owned by cover-archive and article-search | — | — |

### SCR-06 — Public «page not found»

The site-wide not-found page in the site's language. It is **owned by article-search** (its AC-07). Cover-archive builds the minimal step-4 version as [its SCR-03](../cover-archive/screens.md). This feature only routes Admin-looking public addresses to it.

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default (invariant) | An Admin area address placed under a language version, for example `/ru/admin` or `/ru/admin/issues`, gives the ordinary public «page not found» in that language (HTTP 404), with the way back to the archive. It does not lead to the sign-in page. The Admin area belongs to no language version. AC-06; flow 8 «Admin area address placed under a language version»; ADR-0006 | owning features' components — unchanged | cover-archive screens.md SCR-03 |
| other states | N/A: owned by article-search / cover-archive | — | — |

## New components

| Component | Why no existing primitive fits | Registered in design-system |
|---|---|---|
| `Input` (shadcn primitive, `npx shadcn add input`) | SCR-01 needs a password field, and the repo has only `Button` in `src/components/ui/`. This is the standard shadcn primitive, not a hand-rolled one | pending |
| `Label` (shadcn primitive, `npx shadcn add label`) | The password field needs a visible, associated label (SCR-01). The repo has no label primitive | pending |
| `Alert` (shadcn primitive, `npx shadcn add alert`; variants `default` / `destructive`) | Page-level notices on SCR-01 (pause, expired session, unavailable) and SCR-03 (form restored) need an announced, styled block. A `Button` is the wrong role, and no notice primitive exists. `src/app/globals.css` has no `--destructive` token yet. It is added with the primitive (light + dark), and the field messages on SCR-01 use it too | pending |
| `AdminSessionBar` (`src/app/admin/_components/`) | The «Ви увійшли · Вийти» mark on SCR-02, SCR-03 and SCR-04. `SiteHeader` is public: it depends on next-intl, carries the language switch and the public navigation, and none of that may appear in the Ukrainian-only Admin area (ADR-0006) | pending |
| `AdminForm` (`src/app/admin/_components/admin-form.tsx`) | A shared client wrapper that every Admin form that writes must use (sad.md §5 contract table). It handles the `session_ended` answer: it saves the draft, goes to SCR-01, then refills the form and shows the `Alert` (SCR-03). No existing component handles a session-aware form | pending |
