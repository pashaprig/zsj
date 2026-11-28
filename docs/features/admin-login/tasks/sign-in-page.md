---
id: T12
title: "Build the sign-in page SCR-01 with the signIn action and the Admin strings"
layer: "ui"
deps: ["T11"]
blocks: ["T13", "T14", "T15"]
acs: ["AC-01", "AC-02", "AC-03", "AC-07"]
files_hint: ["src/app/admin/sign-in/", "src/app/admin/_lib/strings.ts", "src/components/ui/input.tsx", "src/components/ui/label.tsx", "src/components/ui/alert.tsx", "src/app/globals.css"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T12 — Build the sign-in page SCR-01 with the signIn action and the Admin strings

## Place in the sequence

- **Blocked by:** T11 — guard (`requireSameOrigin`) · **Blocks:** T13 — Admin shell + sign-out, T14 — AdminForm, T15 — public-site + load tests · **Wave:** 6.
- **Lane:** owns `src/app/admin/_lib/strings.ts` (all Admin strings, incl. those T13/T14 render) and `sign-in/actions.ts` (T13 adds `signOut` there later — serialized).

## Why (user story)

> **As a** Admin
> **I want** to enter the Admin password on a sign-in form and get into the Admin area
> **So that** I can manage issues
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task is the screen and the server action the Admin actually uses to get in.

## Inlined context

> Address: `/admin/sign-in?next=<Admin area path>`. […] It is a full page, never a dialog over an Admin page […]. Shell: the plain brand line «ЗСЖ · Адмінка» (text, not a link). There is no `AdminSessionBar`, no language switch and no `SiteHeader`.
>
> | State | Trigger / what shows |
> |---|---|
> | default | Heading «Вхід в адмінку», one field labelled «Пароль» (`type=password`, `autocomplete=current-password`, autofocus), button «Увійти», hidden validated `next`. No username field, no «forgot password» link |
> | validation | Empty field → «Введіть пароль» under the field (`aria-describedby`, `role="alert"`), field invalid. Not counted, also during a pause |
> | error | Wrong password, attempts 1–4 → «Неправильний пароль», no hint; field **emptied**; focus back to the field |
> | error + pause-started | 5th wrong → «Неправильний пароль» + `Alert` «Вхід з цієї адреси призупинено на 15 хвилин.»; form stays enabled |
> | paused | Any non-empty submission from a paused key → `Alert` «Забагато спроб. Спробуйте через N хвилин.» (N rounded up, `Intl.PluralRules('uk')`: хвилину / хвилини / хвилин); field emptied; no live countdown |
> | session-expired | Guard redirect for an expired session or AdminForm `session_ended` → `Alert` «Сесія завершилася. Увійдіть знову.»; `next` kept |
> | unavailable | Auth config unavailable → `Alert` (`destructive`) «Вхід тимчасово недоступний.»; field and button **disabled** |
> | pending | Button «Вхід…» disabled, field read-only (`useFormStatus`) — no double submit |
> | success / redirect | Correct password → set cookie, redirect to the safe target; signed-in Admin opening `/admin/sign-in` → redirect to `/admin` |
>
> Message priority: at most one `Alert` and one field message; unavailable > paused > session-expired note; the note is dropped after the first submit. Page title «Вхід — Адмінка ЗСЖ».
>
> — `screens.md §SCR-01, states table + notes, abridged` · full text: [screens.md](../screens.md)

> | `Input` / `Label` / `Alert` | shadcn primitives (`npx shadcn add input label alert`) […] `src/app/globals.css` has no `--destructive` token yet. It is added with the primitive (light + dark) |
>
> — `screens.md §New components, abridged` · full text: [screens.md](../screens.md)

> | Authentication | cookie `zsj_admin` (HttpOnly, Secure in production, SameSite=Lax, Path=/admin), value `<token>.<sign-in time>` […] |
> | Rate limiting | […] from `X-Real-IP` only […] |
>
> — `sad.md §8, Authentication + Rate limiting rows, abridged` · full text: [sad.md](../sad.md)

> **Hard rule:** the Admin area is Ukrainian-only and outside next-intl — its strings live in `src/app/admin/_lib/strings.ts`. […] add primitives via `npx shadcn add <name>`; tokens live in `src/app/globals.css`. No second styling approach.
>
> — `CLAUDE.md §Conventions, i18n + UI, abridged` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([screens.md](../screens.md) · [sad.md](../sad.md) · [spec.md](../spec.md)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no HTTP API; `signInAction(prevState, formData)` server action (fields `password`, `next`), guarded by `requireSameOrigin()` (allow-listed in the structural test).

## Acceptance criteria

### AC-01 — happy path

> **Given** the Admin is not signed in and opened the sign-in form
> **When** the Admin enters the correct Admin password
> **Then** the Admin lands in the Admin area — on the page they originally asked for, or its start page — and sees that they are signed in; the place they return to is always an Admin area page, and any other destination (another site, a public page, an unknown address) sends them to the Admin area start page instead
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

### AC-02 — error

> **Given** the Admin is not signed in
> **When** the Admin submits an empty or wrong password
> **Then** the system keeps them on the sign-in form, shows «Неправильний пароль» (or «Введіть пароль» when empty) without hinting what was wrong with it, and nothing in the Admin area opens
>
> — `spec.md §5, AC-02, verbatim` · full text: [spec.md](../spec.md)

### AC-03 — error

> **Given** the stored Admin password value or the session secret is missing, unreadable or too short in the server configuration
> **When** the site starts and anyone tries to sign in or uses an existing Admin session
> **Then** the site still starts and the public site keeps working as usual; the sign-in form says that sign-in is temporarily unavailable, nobody is let in with any password, no existing Admin session is accepted, and no built-in or default substitute value is ever used in their place
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

### AC-07 — domain invariant

> **Given** 5 wrong password attempts came from one address within 15 minutes
> **When** a 6th attempt comes from that address — even with the correct password
> **Then** the system refuses it without checking the password and tells the person how many minutes to wait; attempts from other addresses are unaffected, and after 15 minutes the address may try again
>
> — `spec.md §5, AC-07, abridged (counting rules inlined in T2)` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `npx shadcn add input label alert`; add `--destructive` (light + dark) to `src/app/globals.css`.
- [ ] `src/app/admin/_lib/strings.ts` — every Admin string from screens.md SCR-01…SCR-04 and the SCR-03 «form restored» alert, plus `minutesPhrase(n)` with `Intl.PluralRules('uk')`.
- [ ] `src/app/admin/sign-in/actions.ts` — `'use server'`; `signInAction`: `requireSameOrigin()` → read `X-Real-IP` → `signIn` → on `ok` set cookie `zsj_admin` (HttpOnly, `Secure` when `NODE_ENV=production`, SameSite=Lax, Path=/admin, `expires`) and `redirect(returnTo)`; else return the state for the form (never the password).
- [ ] `src/app/admin/sign-in/page.tsx` — server component: valid session → `redirect('/admin')`; reads `getAuthStatus()`, `next`, `expired`; renders the client form.
- [ ] `src/app/admin/sign-in/sign-in-form.tsx` — client form with `useActionState` + `useFormStatus`, every state above.
- [ ] Component tests (`tests/helpers/render.tsx`) per state; action unit test with mocked `next/headers`.

## Edge cases

| Case | Behaviour |
|---|---|
| `next=https://evil.example` | after sign-in → `/admin` |
| Double click on «Увійти» | one request (pending state) — one attempt counted |
| Paused + empty submit | «Введіть пароль» only, no `Alert` change |
| Unavailable + `expired=1` | only the «unavailable» alert (priority) |
| Form posted from another site | refused by `requireSameOrigin()`; no attempt counted; no screen |
| Wrong password | response HTML never contains the typed password |

## Definition of Done

- [ ] Component tests show each SCR-01 state with the exact spec strings «Введіть пароль», «Неправильний пароль»; action tests cover AC-01 (cookie attributes + safe redirect), AC-02, AC-03 (disabled form, nothing accepted) and AC-07 (minutes, plural forms 1/2/5/12).
- [ ] The page works at 360 px without sideways scroll.
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean; structural guard test still green
