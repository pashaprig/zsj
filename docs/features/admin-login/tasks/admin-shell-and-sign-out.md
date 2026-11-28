---
id: T13
title: "Build the Admin shell: AdminSessionBar with «Вийти», start page SCR-02 and Admin not-found SCR-04"
layer: "ui"
deps: ["T11", "T12"]
blocks: []
acs: ["AC-04", "AC-08", "AC-10"]
files_hint: ["src/app/admin/layout.tsx", "src/app/admin/page.tsx", "src/app/admin/[...missing]/page.tsx", "src/app/admin/not-found.tsx", "src/app/admin/_components/admin-session-bar.tsx", "src/app/admin/sign-in/actions.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T13 — Build the Admin shell: AdminSessionBar with «Вийти», start page SCR-02 and Admin not-found SCR-04

## Place in the sequence

- **Blocked by:** T11 — guard, T12 — sign-in page + strings + `actions.ts` · **Blocks:** — · **Wave:** 7 — parallel with T14 and T15.
- **Lane:** shares `src/app/admin/page.tsx` with T11 and `sign-in/actions.ts` with T12 — both earlier, so no conflict in its wave.

## Why (user story)

> **As a** Admin
> **I want** to end my Admin session with one click
> **So that** nobody else can use the Admin area from this browser
>
> — `spec.md §4, US-03, verbatim` · full text: [spec.md](../spec.md)

This task gives a signed-in Admin the visible «signed in · Вийти» mark, the start page and the only «page not found» a Visitor can never see.

## Inlined context

> **SCR-02** `/admin`: `requireAdminPage('/admin')` runs first. default — `AdminSessionBar` shows «Ви увійшли · [Вийти]», under it the h1 «Адмінка ЗСЖ». At 360 px «ЗСЖ · Адмінка» left, «Ви увійшли [Вийти]» right; if it does not fit, «Ви увійшли» is visually hidden (kept for screen readers). No sideways scrolling.
> **«Вийти»** is a `<form action={signOut}>` with a `Button` (`variant="outline"`, `size="sm"`), which works without JavaScript. On success it goes to **SCR-01 default** (flow 4). A sign-out from another site's page is refused by `requireSameOrigin()` and changes nothing.
> **`AdminSessionBar` is display only.** The guard is `requireAdminPage` in each page, not the layout (ADR-0002). The bar appears on SCR-02, SCR-03 and SCR-04, never on SCR-01.
>
> — `screens.md §SCR-02, default + notes, abridged` · full text: [screens.md](../screens.md)

> **SCR-04** `src/app/admin/not-found.tsx`, reached through `src/app/admin/[...missing]/page.tsx`, which calls the guard **first**. default — a valid Admin session and an address that does not exist: HTTP 404, `AdminSessionBar`, h1 «Сторінку не знайдено», muted line «Такої сторінки в адмінці немає.», and the button-link «На стартову адмінки» to `/admin`. Nothing from the address is echoed. redirect — no valid session: **SCR-01**, the same page as for an existing address.
>
> — `screens.md §SCR-04, abridged` · full text: [screens.md](../screens.md)

> alt request sent from another site's page → refused by the same-origin check → nothing changes, the Admin stays signed in
> else request from the site's own page → deletes the session record by token HMAC; removes the record from the in-process cache → clears the cookie, shows the sign-in page
>
> — `sad.md §6, flow 4 «sign out», abridged` · full text: [sad.md](../sad.md)

> **Hard rule:** Admin links use `next/link` — `SiteHeader`, `LanguageSwitcher` and `Link` from `@/i18n/navigation` are **not** usable in the Admin area.
>
> — `screens.md §Source, component inventory, abridged` · full text: [screens.md](../screens.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([screens.md](../screens.md) · [sad.md](../sad.md) · [ADR-0002](../adr/0002-check-the-admin-session-in-every-admin-page-and-action.md)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no HTTP API; `signOutAction()` server action, guarded by `requireSameOrigin()` (allow-listed with `sign-in/actions.ts`).

## Acceptance criteria

### AC-04 — authorization

> **Given** a Visitor without a valid Admin session
> **When** the Visitor opens any page of the Admin area
> **Then** the Visitor sees the sign-in form instead of that page and none of its content; after entering the correct password they land on the page they asked for. The Visitor sees the same sign-in form for every Admin area address, whether or not such a page exists — only a signed-in Admin is ever told a page was not found
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

### AC-08 — happy path

> **Given** the Admin signed in less than 7 days ago in this browser and has not signed out
> **When** the Admin opens any Admin area page
> **Then** the page opens without asking for the password
>
> — `spec.md §5, AC-08, verbatim` · full text: [spec.md](../spec.md)

### AC-10 — happy path

> **Given** the Admin is signed in
> **When** the Admin chooses «Вийти»
> **Then** the Admin sees the sign-in form, opening any Admin area page in that browser asks for the password again, and that session no longer opens the Admin area from any browser — a copy of it taken earlier stops working too; other Admin sessions (other browsers) are unaffected
>
> — `spec.md §5, AC-10, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/app/admin/sign-in/actions.ts` — add `signOutAction`: `requireSameOrigin()` → `signOut(cookie)` → delete cookie `zsj_admin` (Path=/admin) → `redirect('/admin/sign-in')`.
- [ ] `src/app/admin/_components/admin-session-bar.tsx` — «ЗСЖ · Адмінка» + «Ви увійшли» + `Button` «Вийти» in a `<form action={signOutAction}>`; strings from `strings.ts`.
- [ ] `src/app/admin/layout.tsx` — Ukrainian shell; renders `AdminSessionBar` only when `checkSession` is `valid` (display only, never the guard).
- [ ] `src/app/admin/page.tsx` — SCR-02 h1 under the existing guard line.
- [ ] `src/app/admin/[...missing]/page.tsx` — `await requireAdminPage(<path>)` first, then `notFound()`.
- [ ] `src/app/admin/not-found.tsx` — SCR-04 with `Button asChild` + `next/link` to `/admin`.
- [ ] Component tests + an action test (mocked `next/headers`).

## Edge cases

| Case | Behaviour |
|---|---|
| Visitor opens `/admin/does-not-exist` | sign-in page with `next=/admin/does-not-exist` — never a 404 |
| Signed-in Admin opens `/admin/does-not-exist` | SCR-04, HTTP 404, path not echoed |
| «Вийти» posted from another site | refused; session and cookie unchanged |
| «Вийти» clicked twice / with JS disabled | works; second is a harmless no-op |
| Bar on SCR-01 | never rendered |
| 360 px width | no horizontal scroll; «Вийти» stays visible |

## Definition of Done

- [ ] Tests pass: unknown Admin address → redirect for a Visitor, 404 page for a valid session (AC-04); valid session → SCR-02 without sign-in (AC-08); `signOutAction` → cookie cleared, `checkSession` on the same and a copied cookie → `none`, another session still `valid` (AC-10); cross-origin sign-out refused.
- [ ] Structural guard test still green (`[...missing]/page.tsx` guarded; `not-found.tsx`, `layout.tsx` allow-listed).
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
