---
id: T2
title: "Add the address key and the rolling-window pause rules to auth/domain"
layer: "domain"
deps: []
blocks: ["T5"]
acs: ["AC-07"]
files_hint: ["src/modules/auth/domain/address-key.ts", "src/modules/auth/domain/pause.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T2 — Add the address key and the rolling-window pause rules to auth/domain

## Place in the sequence

- **Blocked by:** — · **Blocks:** T5 — signIn and produceStoredPasswordValue use cases · **Wave:** 1 — pure domain; parallel with T1, T3, T4.
- **Lane:** own lane.

## Why (user story)

> **As a** Admin
> **I want** repeated wrong attempts from one address paused for a while
> **So that** guessing the password takes impractically long while I can still sign in from my own address
>
> — `spec.md §4, US-05, verbatim` · full text: [spec.md](../spec.md)

This task encodes AC-07's counting rules as pure functions over a time value, so the pause is testable without waiting and without a server.

## Inlined context

> **Throttle sign-in in the process, before the password is checked** — an in-memory rolling window per address (one IPv4 address or one IPv6 /64, read from the header nginx sets) applies AC-07's counting rules; a paused address is refused before any hashing, so a flood cannot burn the CPU on it. […] Losing the counters on a restart is accepted; an attacker cannot restart the site.
>
> — `sad.md §4, strategic choice 4, abridged` · full text: [sad.md](../sad.md)

> | Rate limiting | In-memory rolling window per address key (IPv4, or IPv6 /64; IPv4-mapped IPv6 counted as IPv4), from `X-Real-IP` only; missing header → one shared «unknown» key + warning |
>
> — `sad.md §8, Rate limiting row, verbatim` · full text: [sad.md](../sad.md)

> S->>S: check fails, 5 wrong attempts in the rolling 15 minutes, pauses K for 15 minutes from now
> S->>S: K paused - password not checked, attempt not counted, pause not extended
> S->>S: pause over, K has 5 fresh attempts, password correct, clears the count for K
>
> — `sad.md §6, flow 6 «pause timeline for one address», steps 7, 12, 25, abridged` · full text: [sad.md](../sad.md)

> | Password-guessing rate per address | ≤ 5 wrong attempts per 15 min (≤ 480 per day) | integration test of the pause; count of refused attempts in the application log |
>
> — `spec.md §6, NFR row 3, verbatim` · full text: [spec.md](../spec.md)

> **Hard rule:** `domain/` — pure types and rules: no I/O, no `next/*`, no Drizzle.
>
> — `CLAUDE.md §Code layout, domain, verbatim` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md)) and follow it. Do not guess.

## Data delta

No DB changes. (Pause counters are never persisted — `data-model.md §Not persisted, by design`.)

## API contract

Internal — no API surface. (Module-internal exports used by T5: `addressKey`, `UNKNOWN_ADDRESS_KEY`, `AttemptState`, `pauseStatus`, `recordWrongAttempt`, constants `ATTEMPT_WINDOW_MS`, `MAX_WRONG_ATTEMPTS`, `PAUSE_MS`.)

## Acceptance criteria

### AC-07 — domain invariant

> **Given** 5 wrong password attempts came from one address within 15 minutes
> **When** a 6th attempt comes from that address — even with the correct password
> **Then** the system refuses it without checking the password and tells the person how many minutes to wait; attempts from other addresses are unaffected, and after 15 minutes the address may try again
>
> Counting rules: only wrong attempts made in the last 15 minutes count (a rolling window); the pause starts at the 5th of them and lasts 15 minutes from that moment; attempts refused during a pause do not count and do not extend it; a successful sign-in clears that address's count; an empty submission («Введіть пароль») is not an attempt; once a pause ends the address has 5 fresh attempts. «One address» means one IPv4 address, or one IPv6 home-network block (/64) — all addresses in that block count together. A pause affects only new sign-in attempts: a valid Admin session used from a paused address keeps working.
>
> — `spec.md §5, AC-07, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/modules/auth/domain/address-key.ts` — `addressKey(raw: string | undefined): string`: IPv4 → itself; IPv4-mapped IPv6 (`::ffff:a.b.c.d`) → the IPv4; IPv6 → its /64 prefix in one canonical form (expand `::`, lower-case); missing or unparsable → `UNKNOWN_ADDRESS_KEY`.
- [ ] `src/modules/auth/domain/pause.ts` — immutable `AttemptState = { wrongAt: number[]; pausedUntil?: number }`; `pauseStatus(state, now)` → `{ paused: true, minutesLeft }` (rounded up) or `{ paused: false }`; `recordWrongAttempt(state, now)` → `{ state, pauseStartedUntil? }` (drops attempts older than 15 min; at the 5th sets `pausedUntil = now + 15 min` and empties `wrongAt`); constants 15 min / 5 / 15 min.
- [ ] Unit tests beside each file — times as plain numbers, no real clock.

## Edge cases

| Case | Behaviour |
|---|---|
| 4 wrong, then the first one ages past 15 min, then 1 wrong | 4 in window — no pause (rolling) |
| 5th wrong at time t | paused until t + 15 min; `pauseStartedUntil` returned once |
| Attempt during the pause | caller must not call `recordWrongAttempt`; status unchanged, pause not extended |
| At t + 15 min exactly | not paused; `wrongAt` empty → 5 fresh attempts |
| `minutesLeft` with 61 s left | 2 |
| `2001:db8:0:0::1` and `2001:db8::ffff` | same key (same /64) |
| `2001:db8:0:1::1` | different key |
| `::ffff:203.0.113.5` | key `203.0.113.5` |
| Header missing / `"garbage"` | `UNKNOWN_ADDRESS_KEY` (shared bucket; the warning is logged by T5) |

## Definition of Done

- [ ] Unit tests for every counting rule above and for IPv4 / IPv6 /64 / IPv4-mapped / unknown keys pass.
- [ ] `auth/domain` stays free of I/O, timers and `Date.now()` (time is a parameter).
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
