---
id: T7
title: "Make auth env optional and add the config reader, keyring, scrypt hasher and in-memory attempt store"
layer: "infra"
deps: ["T1", "T5"]
blocks: ["T10"]
acs: ["AC-03", "AC-07", "AC-12"]
files_hint: ["src/shared/env/index.ts", ".env.example", "src/modules/auth/infra/auth-config.ts", "src/modules/auth/infra/scrypt-hasher.ts", "src/modules/auth/infra/memory-attempt-store.ts", "tests/helpers/auth-config.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T7 — Make auth env optional and add the config reader, keyring, scrypt hasher and in-memory attempt store

## Place in the sequence

- **Blocked by:** T1 — stored value format, T5 — ports · **Blocks:** T10 — wire the auth public API · **Wave:** 3 — parallel with T6 and T8.
- **Lane:** own lane (only task touching `src/shared/env` and `.env.example`).

## Why (user story)

> **As a** Admin
> **I want** a new Admin password set in the server configuration to end every existing Admin session
> **So that** a leaked password or a stolen session stops working as soon as the site restarts with the new value
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

This task turns the two configuration values into «available» (with a keyring) or «unavailable», and supplies the real hashing and the pause counters.

## Inlined context

> **The auth configuration is optional at boot and never defaulted** — `ADMIN_PASSWORD_HASH` and `SESSION_SECRET` become optional in the shared env schema; the `auth` module validates them on its own into «available» or «unavailable» (missing, unreadable stored value, secret shorter than 32 characters). […] no built-in value is ever substituted (AC-03).
>
> — `sad.md §4, strategic choice 5, abridged` · full text: [sad.md](../sad.md)

> Password checks use `scrypt` (N = 2^14, r = 8, p = 1, 16 MiB) with at most one check running at a time, so 10 wrong attempts per second from different addresses cost about half a CPU and leave the rest to public pages (quality goal 2).
>
> — `sad.md §4, strategic choice 4, abridged` · full text: [sad.md](../sad.md)

> | `token_hmac` | HMAC-SHA256(`SESSION_SECRET`, token), base64url, 43 characters. The raw 32-byte token is never stored […] |
> | `password_fingerprint` | HMAC-SHA256(`SESSION_SECRET`, stored password value), base64url, 43 characters. […] |
>
> — `data-model.md §Entities, table admin_session, abridged` · full text: [data-model.md](../data-model.md)

> `testAuthConfig({ password = 'correct horse battery', secret = 'x'.repeat(32) })` — builds an «available» auth configuration with a stored value produced by the real `produceStoredPasswordValue` (with a low scrypt cost in tests). Variants for AC-03 set the secret to 31 characters or drop the stored value.
>
> — `data-model.md §Test fixtures, verbatim` · full text: [data-model.md](../data-model.md)

> **Hard rule:** read env only via `getEnv()` (`src/shared/env`); add every new var to the zod schema and `.env.example`. Never commit secrets.
>
> — `CLAUDE.md §Conventions, Config / secrets, verbatim` · full text: [CLAUDE.md](../../../../CLAUDE.md)

> **Hard rule:** the stored password value and the session secret […] are never logged, committed or stored in the database.
>
> — `sad.md §2, Regulatory, abridged` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([sad.md](../sad.md) · [data-model.md](../data-model.md) · [cli.md](../contracts/cli.md)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. (Configuration surface: `ADMIN_PASSWORD_HASH` — `scrypt:<N>:<r>:<p>:<salt>:<hash>`, optional; `SESSION_SECRET` — ≥ 32 characters, optional.)

## Acceptance criteria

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

### AC-12 — error

> **Given** the Admin prepares a new Admin password for the server configuration with the site's own command
> **When** the password is shorter than 12 characters
> **Then** the command refuses to produce the stored value and tells the Admin the password must be at least 12 characters long. […] no part of an accepted password is ever silently ignored.
>
> — `spec.md §5, AC-12, abridged (length rules inlined in T1)` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/shared/env/index.ts` — `ADMIN_PASSWORD_HASH` and `SESSION_SECRET` → `z.string().optional()` (no `.min`, no default); `.env.example` comments: produced by `npm run admin:password`, secret ≥ 32 chars.
- [ ] `src/modules/auth/infra/auth-config.ts` — `readAuthConfig(env, log)` → `AuthConfigStatus` (T5): missing value, `parseStoredPasswordValue` → `null`, or secret < 32 → `unavailable` + one `auth.config.unavailable` event naming **which** value (never its content); else `available` with a `Keyring` (`newToken` = 32 random bytes base64url; `hmac` = HMAC-SHA256(secret) base64url; `passwordFingerprint` = `hmac(storedValueString)`).
- [ ] `src/modules/auth/infra/scrypt-hasher.ts` — `PasswordHasher`: `hash` with N 16384 / r 8 / p 1, fresh 16-byte salt, 32-byte key (task-level choice); `verify` re-derives with the value's own parameters and compares with `timingSafeEqual`; a one-at-a-time queue around both; cost parameters injectable for tests.
- [ ] `src/modules/auth/infra/memory-attempt-store.ts` — `AttemptStore` backed by a `Map` on `globalThis` (one instance per process); drops entries whose window and pause are over.
- [ ] `tests/helpers/auth-config.ts` — `testAuthConfig(...)` per the fixture above.
- [ ] Unit tests beside each infra file.

## Edge cases

| Case | Behaviour |
|---|---|
| Secret 31 chars / missing hash / hash `scrypt:abc` | `unavailable`, logged once, no keyring |
| Both valid | `available`; fingerprint is 43 chars |
| Hash produced with N = 1024 (test cost) | still verifies — parameters come from the value |
| Two `verify` calls at once | the second starts after the first finishes |
| Same password hashed twice | two different values (new salt), both verify |
| Wrong password | `verify` → `false`, no throw |
| `getEnv()` with neither auth var set | parses fine — the public site boots (AC-03) |

## Definition of Done

- [ ] Unit tests for each `unavailable` reason, the keyring lengths, hash/verify round-trip across cost parameters and the one-at-a-time limiter pass.
- [ ] Existing env tests still pass with both auth vars absent.
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
