---
id: T3
title: "Add session validity, the cookie value format and the return-target rule to auth/domain"
layer: "domain"
deps: []
blocks: ["T5", "T6"]
acs: ["AC-01", "AC-04", "AC-08", "AC-09"]
files_hint: ["src/modules/auth/domain/session.ts", "src/modules/auth/domain/return-target.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T3 — Add session validity, the cookie value format and the return-target rule to auth/domain

## Place in the sequence

- **Blocked by:** — · **Blocks:** T5 — signIn use case, T6 — checkSession and signOut use cases · **Wave:** 1 — pure domain; parallel with T1, T2, T4.
- **Lane:** own lane.

## Why (user story)

> **As a** Admin
> **I want** my Admin session to last 7 days in the browser where I signed in
> **So that** I don't type the password every time I add an issue
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

This task fixes «valid for 7 days from sign-in, and only under the current stored password value», the cookie value shape, and the rule that a return target is always an Admin area page.

## Inlined context

> | Authentication | Admin session: random 32-byte token in cookie `zsj_admin` (HttpOnly, Secure in production, SameSite=Lax, Path=/admin), value `<token>.<sign-in time>`; server record keyed by HMAC-SHA256(session secret, token); valid for 7 days from sign-in, absolute |
>
> — `sad.md §8, Authentication row, verbatim` · full text: [sad.md](../sad.md)

> | `password_fingerprint` | […] A row whose fingerprint differs from the current configuration's is treated as signed out (AC-11) |
> | `expires_at` | `signed_in_at` + 7 days, absolute. Use does not extend it (AC-09). […] |
>
> — `data-model.md §Entities, table admin_session, abridged` · full text: [data-model.md](../data-model.md)

> Address: `/admin/sign-in?next=<Admin area path>`. Guarded Admin pages redirect to it and carry the requested path. The page validates `next`, and any target outside the Admin area becomes `/admin` (AC-01, sad.md §4 UI architecture).
>
> — `screens.md §SCR-01, intro, abridged` · full text: [screens.md](../screens.md)

> **Hard rule:** `domain/` — pure types and rules: no I/O, no `next/*`, no Drizzle.
>
> — `CLAUDE.md §Code layout, domain, verbatim` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [screens.md](../screens.md)) and follow it. Do not guess.

## Data delta

No DB changes. (Defines the rules behind `admin_session.expires_at` and `password_fingerprint`; the table itself is T4.)

## API contract

Internal — no API surface. (Module-internal exports: `SESSION_TTL_MS`, `sessionExpiry`, `sessionStatus`, `formatSessionCookieValue`, `parseSessionCookieValue`, `SESSION_COOKIE_NAME`, `safeReturnTarget`, `ADMIN_START_PATH`.)

## Acceptance criteria

### AC-01 — happy path

> **Given** the Admin is not signed in and opened the sign-in form
> **When** the Admin enters the correct Admin password
> **Then** the Admin lands in the Admin area — on the page they originally asked for, or its start page — and sees that they are signed in; the place they return to is always an Admin area page, and any other destination (another site, a public page, an unknown address) sends them to the Admin area start page instead
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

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

### AC-09 — error

> **Given** the Admin signed in more than 7 days ago in this browser — however recently they used the Admin area since; the 7 days count from sign-in, not from the last activity
> **When** the Admin opens an Admin area page
> **Then** the system shows the sign-in form with a note that the session has expired; after signing in the Admin lands on that page. […]
>
> — `spec.md §5, AC-09, abridged (form-draft part → T14)` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/modules/auth/domain/session.ts` — `SESSION_COOKIE_NAME = 'zsj_admin'`; `SESSION_TTL_MS = 7 days`; `sessionExpiry(signedInAt)`; `sessionStatus({ record?, cookieSignedInAt?, currentFingerprint, now })` → `'valid' | 'expired' | 'none'` (no record + cookie time older than 7 days → `'expired'`, so the guard can show the expiry note after the row is gone; fingerprint mismatch → `'none'`); `formatSessionCookieValue(token, signedInAt)` / `parseSessionCookieValue(v)` → `{ token, signedInAt } | null`.
- [ ] `src/modules/auth/domain/return-target.ts` — `ADMIN_START_PATH = '/admin'`; `safeReturnTarget(next?)` returns `next` only if it is `/admin` or starts with `/admin/`, and is not `/admin/sign-in…`; otherwise `/admin`.
- [ ] Unit tests beside each file.

## Edge cases

| Case | Behaviour |
|---|---|
| Signed in 7 days − 1 s ago, used a minute ago | `valid` |
| Signed in 7 days + 1 s ago, used a minute ago | `expired` (absolute, not sliding) |
| Record present, fingerprint ≠ current | `none` (treated as signed out, no expiry note) |
| Cookie value without `.`, non-numeric time, empty token | `parseSessionCookieValue` → `null` → `none` |
| `next` = `https://evil.example/admin`, `//evil.example`, `/\evil`, `/ru/archive`, `/adminx`, `/admin/../x`, `%2F%2Fevil`, empty | `/admin` |
| `next` = `/admin/sign-in?next=/admin` | `/admin` (no loop) |
| `next` = `/admin/issues/new` (exists or not) | returned unchanged — existence is decided by routing, not here (AC-04) |

## Definition of Done

- [ ] Unit tests for the 7-day absolute validity, fingerprint mismatch, cookie format round-trip and every return-target case above pass.
- [ ] `auth/domain` stays free of I/O and `Date.now()`.
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
