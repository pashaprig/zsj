---
id: T6
title: "Add the checkSession and signOut use cases"
layer: "app"
deps: ["T3", "T5"]
blocks: ["T10"]
acs: ["AC-03", "AC-08", "AC-09", "AC-10", "AC-11"]
files_hint: ["src/modules/auth/application/check-session.ts", "src/modules/auth/application/sign-out.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T6 — Add the checkSession and signOut use cases

## Place in the sequence

- **Blocked by:** T3 — session rules, T5 — ports + signIn · **Blocks:** T10 — wire the auth public API · **Wave:** 3 — parallel with T7 and T8 (it only reads `ports.ts`).
- **Lane:** own lane.

## Why (user story)

> **As a** Admin
> **I want** my Admin session to last 7 days in the browser where I signed in
> **So that** I don't type the password every time I add an issue
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

This task is the decision every Admin page and action asks — «is this cookie a live session?» — and the «Вийти» that kills one session everywhere.

## Inlined context

> S->>S: reads the auth configuration status
> alt auth configuration unavailable → refused, unavailable - no session is accepted
> else no cookie, unknown token, signed out, or a session from an older stored password value → token HMAC not in the cache, or its password fingerprint differs → refused, no session
> else signed in more than 7 days ago, however recently used → refused, expired
> else valid session → finds the token HMAC in the cache, checks 7 days from sign-in and the password fingerprint → session
>
> — `sad.md §6, flow 3 «open an Admin area page», abridged` · full text: [sad.md](../sad.md)

> S->>D: deletes the session record by token HMAC; S->>S: removes the record from the in-process cache […] Later - a copy of that token taken earlier is sent from any browser → token HMAC not in the cache → refused
>
> — `sad.md §6, flow 4 «sign out», abridged` · full text: [sad.md](../sad.md)

> **Session check** (flows 2, 3): reads only the in-process cache and never queries the table (ADR-0001, quality goal 3).
>
> — `data-model.md §Entities, admin_session access patterns, verbatim` · full text: [data-model.md](../data-model.md)

> | Latency p95 added by the Admin session check to an Admin area page or action | ≤ 20 ms | server timing of the check alone, integration test + application log |
>
> — `spec.md §6, NFR row 2, verbatim` · full text: [spec.md](../spec.md)

> **Hard rule:** `application/` — use cases; receive ports (repositories, `Embedder`) as arguments.
>
> — `CLAUDE.md §Code layout, application, verbatim` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md)) and follow it. Do not guess.

## Data delta

No DB changes. (`signOut` calls `SessionStore.deleteByTokenHmac`; `checkSession` calls only `findByTokenHmac`, served from the cache.)

## API contract

Internal — no API surface. `checkSession(cookieValue | undefined, deps)` → `{ kind: 'valid', session: { signedInAt, expiresAt } } | { kind: 'none' } | { kind: 'expired' } | { kind: 'unavailable' }`. `signOut(cookieValue | undefined, deps)` → `void` (idempotent).

## Acceptance criteria

### AC-03 — error

> **Given** the stored Admin password value or the session secret is missing, unreadable or too short in the server configuration
> **When** the site starts and anyone tries to sign in or uses an existing Admin session
> **Then** the site still starts and the public site keeps working as usual; the sign-in form says that sign-in is temporarily unavailable, nobody is let in with any password, no existing Admin session is accepted, and no built-in or default substitute value is ever used in their place
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

### AC-08 — happy path

> **Given** the Admin signed in less than 7 days ago in this browser and has not signed out
> **When** the Admin opens any Admin area page
> **Then** the page opens without asking for the password
>
> — `spec.md §5, AC-08, verbatim` · full text: [spec.md](../spec.md)

### AC-09 — error

> **Given** the Admin signed in more than 7 days ago in this browser — however recently they used the Admin area since; the 7 days count from sign-in, not from the last activity
> **When** the Admin opens an Admin area page
> **Then** the system shows the sign-in form with a note that the session has expired; after signing in the Admin lands on that page. […]
>
> — `spec.md §5, AC-09, abridged (form-draft part → T14)` · full text: [spec.md](../spec.md)

### AC-10 — happy path

> **Given** the Admin is signed in
> **When** the Admin chooses «Вийти»
> **Then** the Admin sees the sign-in form, opening any Admin area page in that browser asks for the password again, and that session no longer opens the Admin area from any browser — a copy of it taken earlier stops working too; other Admin sessions (other browsers) are unaffected
>
> — `spec.md §5, AC-10, verbatim` · full text: [spec.md](../spec.md)

### AC-11 — cross-context

> **Given** one or more Admin sessions were opened before a new stored password value was put into the server configuration — whether for a new password or a freshly produced value for the same password — and the Admin restarted the site through the hosting account
> **When** any of those sessions is used after the restart
> **Then** the system treats it as signed out and asks for the password; an old password is refused and the new one lets the Admin in. Until the restart the previous value stays in force.
>
> — `spec.md §5, AC-11, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/modules/auth/application/check-session.ts` — config unavailable → `unavailable` (before parsing the cookie); parse cookie (T3) → `keyring.hmac(token)` → `findByTokenHmac` → `sessionStatus` (T3) with `keyring.passwordFingerprint`; log the check duration.
- [ ] `src/modules/auth/application/sign-out.ts` — config unavailable or unparsable cookie → no-op; else `deleteByTokenHmac(keyring.hmac(token))`.
- [ ] Unit tests `check-session.test.ts`, `sign-out.test.ts` on the T5 fakes (`fakeClock`).

## Edge cases

| Case | Behaviour |
|---|---|
| Valid session, but config unavailable | `unavailable` — no existing session accepted (AC-03) |
| Record fingerprint ≠ current keyring fingerprint | `none` — «as signed out», no expiry note (AC-11) |
| Signed in 7 d + 1 s ago, record still present | `expired` |
| Record gone, cookie time older than 7 d | `expired` (note shown) |
| Record gone, cookie time recent | `none` |
| Two sessions A, B; sign out A | A → `none`; B → `valid` (AC-10) |
| Copy of A's cookie replayed after sign-out | `none` |
| `signOut` with no / garbage cookie, or twice | no error, no store call on garbage |

## Definition of Done

- [ ] Unit tests for every row above pass, asserting `checkSession` never calls a DB-backed method (only `findByTokenHmac`).
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
