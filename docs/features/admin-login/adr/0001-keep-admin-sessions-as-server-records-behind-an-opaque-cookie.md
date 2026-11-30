---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-11-28"
feature_size: "S"
ticket: "roadmap step 2 — admin-login"
---

# 0001 — Keep Admin sessions as server records behind an opaque cookie

- **Status:** Accepted
- **Date:** 2026-11-28
- **Deciders:** Pavlo (Admin, site owner), during the design walk

## Context

The Admin area needs an Admin session that lasts 7 days from sign-in (spec AC-08, AC-09). The spec adds two ways to end sessions early that pull in different directions: «Вийти» ends that one session and every copy of it, while the Admin's other browsers keep working (AC-10); a new stored password value in the server configuration ends every session once the site restarts (AC-11). With the configuration missing or invalid, no session may be accepted (AC-03). The check runs before every Admin page and action and may add at most 20 ms at p95 (spec §6), but the database (Neon) is ~30–40 ms away from the VPS and the free tier adds a 0.5–1 s cold start after idle. The architecture map's stack line proposed an `iron-session` encrypted cookie.

## Decision drivers

- Spec AC-10: one session and all its copies end on «Вийти», other sessions are unaffected.
- Spec AC-11 and AC-03: a new stored password value ends every session; a missing secret accepts none.
- Spec §6: session check adds p95 ≤ 20 ms.
- sad.md §2: one Next.js process on a small VPS; no new dependency without need; one developer.

## Considered options

1. **Server records behind an opaque cookie** — a random 32-byte token in an httpOnly cookie; table `admin_sessions` keeps HMAC(session secret, token), sign-in time, expiry and a fingerprint of the stored password value; a copy of the live records is cached in the process.
2. **`iron-session` sealed cookie plus a revocation list** — the session (id, sign-in time, password fingerprint) is encrypted inside the cookie; «Вийти» writes the id into `admin_session_revocations` until its 7 days run out; that list is cached in the process.

A stateless sealed cookie with no server state at all was not considered: it cannot end one copy of a session without ending the others, which AC-10 rules out.

## Decision outcome

**Chosen:** Option 1. «A session exists exactly while its record exists» is one idea instead of two (a sealed cookie plus a denylist), so sign-out, expiry clean-up and «which sessions are open» are all plain row operations, and a mistake cannot silently revive a signed-out copy. It needs only `node:crypto`. The session secret keys the token HMAC and the password fingerprint, so a database dump cannot be turned into a working cookie, and a missing secret accepts nothing (AC-03). The in-process cache answers the check in well under a millisecond, which keeps it inside the 20 ms budget that a database round trip alone would break.

## Consequences

**Positive**
- AC-10 and AC-11 follow directly: delete the record; compare the fingerprint with the current stored value.
- No new library; the cookie carries nothing but a random token and the sign-in time.
- Rotating `SESSION_SECRET` is a second «end every session» lever.

**Negative**
- A new table (`admin_sessions`) and a migration — the `data-model` stage is not skipped.
- The cache is correct only while the site is one process; it lives on `globalThis` so every server bundle in that process sees one copy, and the guard never runs in `src/proxy.ts`.
- The architecture map's `iron-session` line is now wrong until `/sdd:survey` refreshes it (sad.md §1 override).

**Neutral**
- Moving to two processes later means reading records from the database on every check (or a shared cache) and relaxing the 20 ms target — a change inside `auth/infra` only.
- The browser keeps the cookie past the 7 days so the site can tell «expired» from «signed out» (AC-09); an expired cookie opens nothing.

## Links

- Spec: [[../spec.md]] AC-03, AC-08, AC-09, AC-10, AC-11, §6
- SAD: [[../sad.md]] §4 choice 1, §8 Authentication
- Related ADR: [[0002-check-the-admin-session-in-every-admin-page-and-action]]
