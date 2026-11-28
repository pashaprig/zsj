---
id: T1
title: "Add the password policy and the stored password value format to auth/domain"
layer: "domain"
deps: []
blocks: ["T5", "T7"]
acs: ["AC-03", "AC-12"]
files_hint: ["src/modules/auth/domain/password.ts", "src/modules/auth/domain/stored-password-value.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T1 — Add the password policy and the stored password value format to auth/domain

## Place in the sequence

- **Blocked by:** — · **Blocks:** T5 — signIn and produceStoredPasswordValue use cases, T7 — auth config, scrypt hasher, attempt store · **Wave:** 1 — pure domain, no I/O; starts in parallel with T2, T3, T4.
- **Lane:** own lane.

## Why (user story)

> **As a** Admin
> **I want** a new Admin password set in the server configuration to end every existing Admin session
> **So that** a leaked password or a stolen session stops working as soon as the site restarts with the new value
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

This task fixes the one password rule (12–128 characters as typed) and the one parser/serializer of the stored password value that the site and the password command share.

## Inlined context

> domain/ — password policy (NFC, 12–128 code points), […]
>
> — `sad.md §5, internal decomposition, auth/domain line, abridged` · full text: [sad.md](../sad.md)

> - The password is read twice. The line ending that finishes each entry is not part of the password. Nothing else is trimmed or dropped: leading, trailing and inner spaces count (spec AC-12, «no part of an accepted password is ever silently ignored»).
> - The password is normalized to Unicode NFC, then its length is counted in code points, as typed. A Cyrillic letter counts the same as a Latin one (spec AC-12, sad.md §5 domain).
> - Accepted length: **12–128** characters inclusive (spec AC-12, §6). An empty entry is 0 characters and is refused as too short.
>
> — `contracts/cli.md §Input rules, abridged` · full text: [cli.md](../contracts/cli.md)

> ```
> scrypt:<N>:<r>:<p>:<salt>:<hash>
> ```
> - `<N>`, `<r>`, `<p>` — the scrypt cost parameters in decimal; the current values are `16384`, `8`, `1` (sad.md §4 choice 4).
> - `<salt>` — fresh random bytes on every run, base64url without padding.
> - `<hash>` — the scrypt output, base64url without padding.
> - The value contains only `[A-Za-z0-9_:-]`. It has no `$`, which the Next.js env loader would expand as a variable, and no quotes are needed in an env file.
> - The value carries its own parameters, so a value produced with other cost parameters still verifies (sad.md §7 scaling).
>
> — `contracts/cli.md §Output, Stored password value format, verbatim` · full text: [cli.md](../contracts/cli.md)

> The reader and this command share one parser/serializer in `auth/domain`, so the two cannot disagree on the format.
>
> — `contracts/cli.md §What reads the printed value, verbatim` · full text: [cli.md](../contracts/cli.md)

> **Hard rule:** `domain/` — pure types and rules: no I/O, no `next/*`, no Drizzle.
>
> — `CLAUDE.md §Code layout, domain, verbatim` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [cli.md](../contracts/cli.md)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. (Module-internal exports used by T5/T7: `checkPasswordPolicy`, `PASSWORD_MIN_LENGTH`, `PASSWORD_MAX_LENGTH`, `formatStoredPasswordValue`, `parseStoredPasswordValue`, type `StoredPasswordValue`.)

## Acceptance criteria

### AC-12 — error

> **Given** the Admin prepares a new Admin password for the server configuration with the site's own command
> **When** the password is shorter than 12 characters
> **Then** the command refuses to produce the stored value and tells the Admin the password must be at least 12 characters long. Length is counted in letters and symbols as typed — a Cyrillic letter counts the same as a Latin one. A password longer than 128 characters is refused the same way, with the upper limit named; no part of an accepted password is ever silently ignored.
>
> — `spec.md §5, AC-12, verbatim` · full text: [spec.md](../spec.md)

### AC-03 — error

> **Given** the stored Admin password value or the session secret is missing, unreadable or too short in the server configuration
> **When** the site starts and anyone tries to sign in or uses an existing Admin session
> **Then** the site still starts and the public site keeps working as usual; the sign-in form says that sign-in is temporarily unavailable, nobody is let in with any password, no existing Admin session is accepted, and no built-in or default substitute value is ever used in their place
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

This task owns only the «unreadable stored value» part of AC-03: `parseStoredPasswordValue` returns `null` for anything that is not the exact format — T7 turns that into «unavailable».

## Checklist

- [ ] `src/modules/auth/domain/password.ts` — `PASSWORD_MIN_LENGTH = 12`, `PASSWORD_MAX_LENGTH = 128`; `checkPasswordPolicy(raw)` → `{ ok: true, normalized }` (NFC) or `{ ok: false, reason: 'too_short' | 'too_long', limit }`; length = code points of the NFC string (`[...s].length`), nothing trimmed.
- [ ] `src/modules/auth/domain/stored-password-value.ts` — type `StoredPasswordValue = { N, r, p, salt: Uint8Array, hash: Uint8Array }`; `formatStoredPasswordValue(v)` → `scrypt:N:r:p:<salt>:<hash>` (base64url, no padding); `parseStoredPasswordValue(s)` → value or `null`.
- [ ] Unit tests beside each file (`*.test.ts`).

## Edge cases

| Case | Behaviour |
|---|---|
| 11 / 12 / 128 / 129 code points | too_short (limit 12) / ok / ok / too_long (limit 128) |
| 12 Cyrillic letters | ok — counts like 12 Latin letters |
| `e` + combining acute (U+0301) | NFC folds to one code point before counting |
| Emoji outside BMP (surrogate pair) | counts as 1 code point |
| Leading/trailing/inner spaces | kept and counted; never trimmed |
| Empty string | too_short |
| Stored value with `$`, wrong prefix, 5 or 7 fields, non-decimal N/r/p, empty salt or hash, padding `=` | `parseStoredPasswordValue` → `null` |
| format → parse round-trip | returns equal N, r, p, salt, hash |

## Definition of Done

- [ ] Unit tests for the length policy (incl. Cyrillic, NFC, astral chars, spaces) and for the stored-value round-trip and every malformed form pass.
- [ ] `auth/domain` imports no `node:fs`, `next/*` or Drizzle.
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
