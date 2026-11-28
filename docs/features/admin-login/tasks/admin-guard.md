---
id: T11
title: "Add the Admin guard, the /admin response headers and the structural guard test"
layer: "ports"
deps: ["T10"]
blocks: ["T12", "T13", "T14"]
acs: ["AC-04", "AC-05"]
files_hint: ["src/app/admin/_lib/guard.ts", "src/app/admin/_lib/guard.test.ts", "src/app/admin/page.tsx", "next.config.ts", "tests/admin-guard.test.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T11 — Add the Admin guard, the /admin response headers and the structural guard test

## Place in the sequence

- **Blocked by:** T10 — auth public API · **Blocks:** T12 — sign-in page, T13 — Admin shell + sign-out, T14 — AdminForm · **Wave:** 5 — the lock itself; parallel with T9.
- **Lane:** shares `src/app/admin/page.tsx` with T13 — serialized (T13 depends on this task).

## Why (user story)

> **As a** Admin
> **I want** every page and every action of the Admin area refused to a Visitor
> **So that** nobody but me can see or change the site's content
>
> — `spec.md §4, US-04, verbatim` · full text: [spec.md](../spec.md)

This task is the guard every Admin page and action calls first, and the CI test that fails when one forgets.

## Inlined context

> **Chosen:** Option 1. It checks the session on every path that reaches an action, whether a page offered it or not, and it runs in the same process instance as the session cache, so the check stays inside 20 ms. The structural test turns «forgot the guard» from a silent hole into a red build. […]
>
> — `adr/0002-check-the-admin-session-in-every-admin-page-and-action.md §Decision outcome, abridged` · full text: [ADR-0002](../adr/0002-check-the-admin-session-in-every-admin-page-and-action.md)

> | Every Admin page | First line `await requireAdminPage('/admin/…')`; never reads admin data before it |
> | Every Admin action (server action or route handler) | First line `await requireAdminAction()`; on refusal does nothing else — no write, no file kept, no paid call. A server action returns the fixed result `session_ended`; a route handler returns `toErrorResponse(new UnauthorizedError('Session ended'))` — the same code and message for every action |
> | New Admin route files | Covered automatically by the structural test; a deliberate exception (layout, not-found, the sign-in page, and the sign-in/sign-out actions, which call `requireSameOrigin()` instead) needs an entry in the test's allow-list with a reason |
>
> — `sad.md §5, contract for later Admin area features, abridged` · full text: [sad.md](../sad.md)

> | Cross-site forgery | Server actions' built-in same-origin check plus `requireSameOrigin()` refusing any non-GET request whose `Origin` (or `Sec-Fetch-Site`) is not the site itself — called inside `requireAdminAction()` for every Admin action, and directly by sign-in and sign-out |
> | Caching and framing | `/admin/*` responses: `Cache-Control: no-store`, `Content-Security-Policy: frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Robots-Tag: noindex`; every Admin route is rendered per request |
>
> — `sad.md §8, Cross-site forgery + Caching and framing rows, verbatim` · full text: [sad.md](../sad.md)

> **Hard rule:** `src/proxy.ts` stays out of `/admin`.
>
> — `sad.md §4, strategic choice 2, abridged` · full text: [sad.md](../sad.md)

> **Hard rule:** Next.js APIs only in `src/app/`. Route handlers return `toErrorResponse(err)` […] Never leak stack traces.
>
> — `CLAUDE.md §Code layout + §Conventions, Errors, abridged` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Task-level decision:** the guard redirects to `/admin/sign-in?next=<path>` and adds `&expired=1` when `checkSession` says `expired`, so SCR-01 can show the expiry note; `unavailable` needs no flag (SCR-01 reads `getAuthStatus()` itself).

**Fallback:** insufficient or contradicted by the code → read the named file in full
([sad.md](../sad.md) · [ADR-0002](../adr/0002-check-the-admin-session-in-every-admin-page-and-action.md) · [screens.md](../screens.md)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

No HTTP API is authored (sad.md §4). Refusal shapes this task owns: server action → the constant `SESSION_ENDED = 'session_ended'`; route handler → `401 { "error": { "code": "unauthorized", "message": "Session ended" } }` via `toErrorResponse(new UnauthorizedError('Session ended'))`.

## Acceptance criteria

### AC-04 — authorization

> **Given** a Visitor without a valid Admin session
> **When** the Visitor opens any page of the Admin area
> **Then** the Visitor sees the sign-in form instead of that page and none of its content; after entering the correct password they land on the page they asked for. The Visitor sees the same sign-in form for every Admin area address, whether or not such a page exists — only a signed-in Admin is ever told a page was not found
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

### AC-05 — domain invariant

> **Given** a Visitor without a valid Admin session
> **When** the Visitor triggers any Admin area action directly, without going through its page — one that shows admin data (drafts, previews, article lists), changes content, or spends the paid search budget
> **Then** the system refuses the action, nothing on the site changes, no admin data is shown, no paid work is started, and the Visitor learns nothing about what the action would have done — the rule «nothing in the Admin area can be seen or changed without a valid Admin session» holds for actions as well as pages
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/app/admin/_lib/guard.ts` — `requireAdminPage(path)` (reads cookie via `cookies()`, calls `checkSession`; `valid` → session; else `redirect('/admin/sign-in?next=…[&expired=1]')`); `requireSameOrigin()` (non-GET whose `Origin` host ≠ request host, or `Sec-Fetch-Site` present and ≠ `same-origin` → refused); `requireAdminAction()` → `requireSameOrigin()` then `checkSession` → session or `SESSION_ENDED`; `refuseRoute()` for route handlers.
- [ ] `src/app/admin/page.tsx` — first line `await requireAdminPage('/admin')` (keeps the structural test green; SCR-02 content is T13).
- [ ] `next.config.ts` — `headers()` for `/admin/:path*` with the four headers above.
- [ ] `tests/admin-guard.test.ts` — walks `src/app/admin/**`: every `page.tsx` calls `requireAdminPage`, every `route.ts` handler and every exported function of a `'use server'` file calls `requireAdminAction` as its first statement; allow-list `{ file, reason }` for `layout.tsx`, `not-found.tsx`, `sign-in/page.tsx`, `sign-in/actions.ts` (uses `requireSameOrigin`).
- [ ] `src/app/admin/_lib/guard.test.ts` — unit tests with `vi.mock('next/headers')` / `next/navigation`.

## Edge cases

| Case | Behaviour |
|---|---|
| No cookie / signed-out / old-fingerprint cookie on a page | redirect to sign-in with `next`, no `expired` flag |
| Expired cookie on a page | redirect with `&expired=1` |
| Auth unavailable on a page | redirect to sign-in (SCR-01 shows «unavailable») |
| Action with a valid cookie but `Origin: https://evil.example` | `SESSION_ENDED`; `checkSession` never called |
| Action with no `Origin` and no `Sec-Fetch-Site` (script) | origin check passes; refused by the session check if no valid cookie |
| Refused action / route | identical answer for every action and reason — no detail |
| A new `page.tsx` without the guard | `tests/admin-guard.test.ts` fails naming the file |
| `curl -I /admin` | `Cache-Control: no-store`, `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, `X-Robots-Tag: noindex` |

## Definition of Done

- [ ] Guard unit tests pass for every edge case above; the structural test passes on the current tree and fails on a fixture page without the guard.
- [ ] `src/proxy.ts` is unchanged and its matcher still excludes `admin`.
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
