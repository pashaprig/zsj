---
id: T5
title: "Add the auth ports and the signIn and produceStoredPasswordValue use cases"
layer: "app"
deps: ["T1", "T2", "T3"]
blocks: ["T6", "T7", "T8"]
acs: ["AC-01", "AC-02", "AC-03", "AC-07", "AC-12"]
files_hint: ["src/modules/auth/application/ports.ts", "src/modules/auth/application/sign-in.ts", "src/modules/auth/application/produce-stored-password-value.ts", "src/modules/auth/application/fakes.test-helpers.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T5 — Add the auth ports and the signIn and produceStoredPasswordValue use cases

## Place in the sequence

- **Blocked by:** T1 — password policy + stored value format, T2 — address key + pause rules, T3 — session rules · **Blocks:** T6 — checkSession/signOut, T7 — config + hasher + attempt store, T8 — session repository + cache · **Wave:** 2 — defines every port the infra tasks implement.
- **Lane:** own lane. `ports.ts` is the contract file: T7 and T8 implement it but start only after this task commits, so nothing is compile-coupled.

## Why (user story)

> **As a** Admin
> **I want** to enter the Admin password on a sign-in form and get into the Admin area
> **So that** I can manage issues
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task is the sign-in decision itself — every branch of flow 1 — plus the use case the password command calls.

## Inlined context

> application/ signIn, checkSession, signOut, produceStoredPasswordValue; ports: SessionStore, PasswordHasher, AttemptStore, Clock
>
> — `sad.md §5, internal decomposition, auth/application line, verbatim` · full text: [sad.md](../sad.md)

> alt auth configuration unavailable → «sign-in is temporarily unavailable», nobody is let in
> else empty password → empty, not counted → «Введіть пароль»
> else address paused → paused, minutes left — password not checked
> else wrong password → scrypt check (one at a time), count the attempt, start a pause at the 5th → «Неправильний пароль»
> else correct password → creates the session record (token HMAC, sign-in time, expiry, password fingerprint); adds the record to the in-process cache, clears the address count → session token, safe return target
>
> — `sad.md §6, flow 1 «sign in», alt branches, abridged` · full text: [sad.md](../sad.md)

> **Sign-in** (flow 1, correct password): `INSERT` one row. In the same step, `DELETE … WHERE expires_at <= $now` clears expired rows.
>
> — `data-model.md §Entities, admin_session access patterns, verbatim` · full text: [data-model.md](../data-model.md)

> Log lines (no password, no token, no secret ever logged): `auth.sign_in.refused` (address key, reason: wrong | paused), `auth.pause.started` (address key, until), `auth.config.unavailable` (which value, at startup), `auth.client_address.missing` (warning — nginx header absent). Timings in the log: sign-in attempt duration […]
>
> — `sad.md §7, Monitoring, abridged` · full text: [sad.md](../sad.md)

> **Hard rule:** `application/` — use cases; receive ports (repositories, `Embedder`) as arguments.
>
> — `CLAUDE.md §Code layout, application, verbatim` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Task-level decision (not in sad):** keyed hashing (`newToken`, `hmac(token)`, password fingerprint) needs `SESSION_SECRET`, so it sits behind a fifth port `Keyring`, and logging behind a sixth, `AuthLog`. T7 builds both from the auth configuration; an unavailable configuration has no keyring, so nothing can be signed or accepted (AC-03). Spec §8 OQ-2 default holds: a started pause is only logged, no notification.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md)) and follow it. Do not guess.

## Data delta

No DB changes. (Writes `admin_session` only through the `SessionStore` port: `insert`, `deleteExpired(now)`.)

## API contract

Internal — no API surface. `signIn(input, deps)` → `{ kind: 'unavailable' } | { kind: 'empty' } | { kind: 'paused', minutesLeft } | { kind: 'wrong', pauseStarted: boolean } | { kind: 'ok', cookieValue, expiresAt, returnTo }`. `produceStoredPasswordValue(password, hasher)` → `{ ok: true, value } | { ok: false, reason: 'too_short' | 'too_long', limit }`.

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
> Counting rules: […] attempts refused during a pause do not count and do not extend it; a successful sign-in clears that address's count; an empty submission («Введіть пароль») is not an attempt; […]
>
> — `spec.md §5, AC-07, abridged (full rules inlined in T2)` · full text: [spec.md](../spec.md)

### AC-12 — error

> **Given** the Admin prepares a new Admin password for the server configuration with the site's own command
> **When** the password is shorter than 12 characters
> **Then** the command refuses to produce the stored value and tells the Admin the password must be at least 12 characters long. Length is counted in letters and symbols as typed — a Cyrillic letter counts the same as a Latin one. A password longer than 128 characters is refused the same way, with the upper limit named; no part of an accepted password is ever silently ignored.
>
> — `spec.md §5, AC-12, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/modules/auth/application/ports.ts` — `SessionStore` (`insert(record)`, `findByTokenHmac(hmac)` sync from cache, `deleteByTokenHmac(hmac)`, `deleteExpired(now)`), `PasswordHasher` (`hash(normalized)`, `verify(normalized, stored)`), `AttemptStore` (`get(key)`, `set(key, state)`, `clear(key)`), `Clock` (`now(): Date`), `Keyring` (`newToken()`, `hmac(value)`, `passwordFingerprint`), `AuthLog` (`event(name, fields)`), and `AuthConfigStatus = { status: 'available', storedPasswordValue, keyring } | { status: 'unavailable' }`.
- [ ] `src/modules/auth/application/sign-in.ts` — branch order exactly: unavailable → empty → paused → verify → wrong (record, maybe pause, log) → ok (`newId()` row with `signed_in_at`, `expires_at = +7 d`, fingerprint; `insert`; `deleteExpired(now)`; clear the address count); `returnTo = safeReturnTarget(next)`; NFC-normalize the typed password before `verify` (same rule as the command); log the attempt duration.
- [ ] `src/modules/auth/application/produce-stored-password-value.ts` — `checkPasswordPolicy` then `hasher.hash(normalized)` → `formatStoredPasswordValue`.
- [ ] `src/modules/auth/application/fakes.test-helpers.ts` — `fakeClock(start)` with `advance(ms)`, in-memory fakes of every port.
- [ ] Unit tests `sign-in.test.ts`, `produce-stored-password-value.test.ts` on the fakes.

## Edge cases

| Case | Behaviour |
|---|---|
| Config unavailable, correct password | `unavailable`; hasher never called; nothing counted |
| Empty password while paused | `empty` — not an attempt, pause untouched |
| Paused, correct password | `paused` with minutes left; `verify` never called; not counted |
| 5th wrong | `wrong` + `pauseStarted: true`; logs `auth.sign_in.refused` and `auth.pause.started` |
| Correct after 3 wrong | `ok`; that address's count cleared |
| `rawAddress` undefined | key `unknown`; logs `auth.client_address.missing` |
| Log fields | never contain the password, token, cookie value, secret or stored value |
| Password 129 chars to `produceStoredPasswordValue` | `too_long`, limit 128; hasher never called |

## Definition of Done

- [ ] Unit tests cover each flow-1 branch (AC-01, AC-02, AC-03, AC-07) and both AC-12 refusals, asserting that `verify` is not called when unavailable / empty / paused.
- [ ] `auth/application` imports no `node:crypto`, Drizzle or `next/*` — only ports and `auth/domain`.
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
