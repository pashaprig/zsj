---
id: T10
title: "Wire the auth use cases into the module's public API and warm the session cache at startup"
layer: "wiring"
deps: ["T6", "T7", "T8"]
blocks: ["T9", "T11"]
acs: ["AC-03", "AC-10", "AC-11"]
files_hint: ["src/modules/auth/index.ts", "src/modules/auth/infra/compose.ts", "src/instrumentation.ts", "src/modules/auth/auth.int.test.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T10 — Wire the auth use cases into the module's public API and warm the session cache at startup

## Place in the sequence

- **Blocked by:** T6 — checkSession/signOut, T7 — config + hasher + attempt store, T8 — session repository + cache · **Blocks:** T9 — password command, T11 — Admin guard · **Wave:** 4 — the join point; everything outside the module waits for this public API.
- **Lane:** own lane (only task touching `src/modules/auth/index.ts`).

## Why (user story)

> **As a** Admin
> **I want** a new Admin password set in the server configuration to end every existing Admin session
> **So that** a leaked password or a stolen session stops working as soon as the site restarts with the new value
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

This task assembles real infra behind the use cases and proves end-to-end, on a real DB, that sign-out and a new stored value kill sessions.

## Inlined context

> index.ts public API: the use cases wired to infra, the guard results, the config status
> src/instrumentation.ts warms the session cache at startup
>
> — `sad.md §5, internal decomposition, abridged` · full text: [sad.md](../sad.md)

> S->>S: validates the stored password value and the session secret
> alt a value is missing or unreadable, or the secret is shorter than 32 characters → marks auth unavailable, logs auth.config.unavailable, substitutes no default; the public site starts and works as usual
> else both values valid → computes the password fingerprint of the new stored value; loads the live session records (expiry later than now); caches only the records whose password fingerprint matches the new value
>
> — `sad.md §6, flow 5 «restart with a new stored password value», abridged` · full text: [sad.md](../sad.md)

> **How verify:** the structural test over `src/app/admin/**` (ADR-0002); integration tests of `checkSession` / `requireAdminAction` for each refusal reason on `createTestDb()`, including one that replays a copied session token after «Вийти» and after a new stored password value.
>
> — `sad.md §10, QG-1, verbatim` · full text: [sad.md](../sad.md)

> | First session check after a restart or a long idle waits for the DB cold start (0.5–1 s) | Low | Warm the cache at startup (`src/instrumentation.ts`); steady-state checks never touch the DB |
>
> — `sad.md §11, risk row 6, verbatim` · full text: [sad.md](../sad.md)

> **Hard rule:** Outside a module, import **only** `@/modules/<module>` (ESLint `no-restricted-imports` enforces it). […] Next.js APIs only in `src/app/`.
>
> — `CLAUDE.md §Code layout, abridged` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([sad.md](../sad.md) · [data-model.md](../data-model.md) · [ADR-0001](../adr/0001-keep-admin-sessions-as-server-records-behind-an-opaque-cookie.md)) and follow it. Do not guess.

## Data delta

No DB changes. (Reads/writes `admin_session` through T8's store.)

## API contract

Internal — no HTTP surface. Public module exports (`@/modules/auth`): `signIn`, `checkSession`, `signOut`, `produceStoredPasswordValue`, `getAuthStatus`, `warmAuth`, the result types, `SESSION_COOKIE_NAME`, `SESSION_TTL_MS`, `safeReturnTarget`.

## Acceptance criteria

### AC-03 — error

> **Given** the stored Admin password value or the session secret is missing, unreadable or too short in the server configuration
> **When** the site starts and anyone tries to sign in or uses an existing Admin session
> **Then** the site still starts and the public site keeps working as usual; the sign-in form says that sign-in is temporarily unavailable, nobody is let in with any password, no existing Admin session is accepted, and no built-in or default substitute value is ever used in their place
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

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

- [ ] `src/modules/auth/infra/compose.ts` — builds the deps once per process, **lazily** on first call (nothing runs at import or build time): `readAuthConfig(getEnv())`, scrypt hasher, memory attempt store, session store over `getDb()`, system clock, stdout JSON `AuthLog`.
- [ ] `src/modules/auth/index.ts` — export the use cases bound to `compose()`, plus `getAuthStatus()` and `warmAuth()` (config + `warmSessionCache`); keep exports to what the guard, pages, actions and the command need.
- [ ] `src/instrumentation.ts` — `register()` calls `warmAuth()` only when `process.env.NEXT_RUNTIME === 'nodejs'`; an error is logged, never thrown (the public site must boot).
- [ ] `src/modules/auth/auth.int.test.ts` on `createTestDb()` with `testAuthConfig` + `seedAdminSession` (compose with injected env/db for tests).

## Edge cases

| Case | Behaviour |
|---|---|
| Restart with a fresh value for the **same** password | old sessions refused (fingerprint differs), same password signs in (AC-11) |
| Before the restart (process still has the old config) | old sessions keep working — the config is read once per process |
| Auth config unavailable at startup | `warmAuth` logs and returns; public pages unaffected; `signIn` / `checkSession` → `unavailable` |
| DB unreachable during warm-up | logged; first check sees an empty cache → `none` (Admin signs in again) — never a crash |
| Sign out, then check with the same cookie in another module import | `none` immediately (`globalThis` cache) |

## Definition of Done

- [ ] Integration test passes: sign in → `valid`; sign out → `none` for the same and a copied cookie; another session stays `valid`; restart with a new stored value (re-compose + warm) → old session `none`, old password `wrong`, new password `ok`; unavailable config → `unavailable` for both.
- [ ] The test measures `checkSession` on a warm cache: p95 over 200 calls ≤ 20 ms (spec §6).
- [ ] `npm run build` succeeds with neither auth env var set.
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
