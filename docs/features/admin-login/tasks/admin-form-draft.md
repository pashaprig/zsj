---
id: T14
title: "Build AdminForm: keep an expired form's fields in the tab and refill them after sign-in"
layer: "ui"
deps: ["T11", "T12"]
blocks: []
acs: ["AC-09"]
files_hint: ["src/app/admin/_components/admin-form.tsx", "src/app/admin/_components/admin-form.test.tsx"]
owner: "Pavlo"
estimate: "M"
context_budget: "S"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T14 — Build AdminForm: keep an expired form's fields in the tab and refill them after sign-in

## Place in the sequence

- **Blocked by:** T11 — `SESSION_ENDED` result, T12 — sign-in page + strings · **Blocks:** — (issue-create and article-search build their forms on it) · **Wave:** 7 — parallel with T13 and T15.
- **Lane:** own lane (reads `strings.ts`, does not edit it).

## Why (user story)

> **As a** Admin
> **I want** my Admin session to last 7 days in the browser where I signed in
> **So that** I don't type the password every time I add an issue
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

When the 7 days run out mid-form, this task makes sure the Admin loses nothing but the chosen file.

## Inlined context

> **An expired form keeps its input in the browser tab, never on the server** — […] The shared `AdminForm` client helper saves the typed fields to the tab's `sessionStorage` when an action answers «session ended», sends the Admin to sign-in with the form's address, and refills the fields after sign-in; a chosen file is chosen again (AC-09, issue-create AC-13). The server keeps nothing from a request without a session.
>
> — `sad.md §4, strategic choice 3, abridged` · full text: [sad.md](../sad.md)

> | form session-ended | An `AdminForm` is sent and the action answers with the fixed `session_ended` […]. `AdminForm` saves the typed fields (no files) to the tab's `sessionStorage`, keyed by the form's address, and navigates to **SCR-01 session-expired** with `next=<form address>`. |
> | form restored | The first render of that form address after a successful sign-in, in the same tab, with a saved draft. The fields are refilled from the draft and the draft is then deleted. **File fields stay empty**. An `Alert` above the form says: «Сесія завершилася, нічого не збережено. Перевірте дані й надішліть ще раз.» When the form has a file field, it adds: «Файл (наприклад, обкладинку) оберіть знову.» The Admin sends the form again themselves; there is no automatic resend. |
>
> **Draft lifetime:** the draft lives only in that tab's `sessionStorage`. It is lost when the tab closes and is never sent to the server before the Admin resends the form. It contains no password and no file.
>
> — `screens.md §SCR-03, form rows + notes, abridged` · full text: [screens.md](../screens.md)

> | Every Admin form that writes | Built on `AdminForm`, which handles `session_ended` (§4 choice 3); file fields are never restored |
>
> — `sad.md §5, contract for later Admin area features, verbatim` · full text: [sad.md](../sad.md)

> **Hard rule (browser storage):** wrap every `sessionStorage` read and write in try/catch; the form must work when storage is unavailable.
>
> — task-level rule, derived from `sad.md §4 choice 3` («the server keeps nothing») — storage failure must never block a submit

**Fallback:** insufficient or contradicted by the code → read the named file in full
([screens.md](../screens.md) · [sad.md](../sad.md)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no HTTP API. Component contract: `<AdminForm action={serverAction} formKey={pathname}>…fields…</AdminForm>`; the wrapped server action returns `SESSION_ENDED` (T11) on refusal, anything else is passed to the caller's render.

## Acceptance criteria

### AC-09 — error

> **Given** the Admin signed in more than 7 days ago in this browser — however recently they used the Admin area since; the 7 days count from sign-in, not from the last activity
> **When** the Admin opens an Admin area page
> **Then** the system shows the sign-in form with a note that the session has expired; after signing in the Admin lands on that page. If the session expired while the Admin was submitting a form (e.g. a new article or cover), nothing is saved, but what the Admin entered is not lost: after signing in they can send it again without retyping it. A file chosen in that form (e.g. a cover picture) is the exception: it must be chosen again, because the site never keeps a file sent without a valid Admin session (issue-create AC-13)
>
> — `spec.md §5, AC-09, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/app/admin/_components/admin-form.tsx` — `'use client'`; wraps `useActionState`; on `SESSION_ENDED` collects named fields except `type=file` and `type=password`, saves JSON under `admin-form-draft:<formKey>`, then `router.push('/admin/sign-in?next=<formKey>&expired=1')`; on mount, if a draft exists → refill inputs/selects/checkboxes/textarea, delete the draft, show the `Alert` (+ file sentence when the form has a file input).
- [ ] `src/app/admin/_components/admin-form.test.tsx` — with `tests/helpers/render.tsx` and a fake action.

## Edge cases

| Case | Behaviour |
|---|---|
| Form with text, checkbox, select and file fields | text/checkbox/select restored; file empty; both alert sentences |
| Form without a file field | only the first alert sentence |
| `sessionStorage` throws (private mode) | navigates to sign-in anyway; no refill, no crash |
| Draft from another form address | ignored |
| Refill shown once | draft deleted after refill; a reload shows the empty form |
| Action returns a normal result | no draft, no navigation |
| No automatic resend | the form waits for the Admin's click |

## Definition of Done

- [ ] Component tests pass: `SESSION_ENDED` → draft saved without file/password values and navigation with `next` + `expired=1`; remount → fields refilled, file empty, alert text exact, draft gone; storage failure path works.
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
