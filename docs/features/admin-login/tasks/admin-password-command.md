---
id: T9
title: "Add the admin:password command that prints the stored password value"
layer: "ports"
deps: ["T10"]
blocks: []
acs: ["AC-12"]
files_hint: ["scripts/admin-password.ts", "scripts/admin-password.test.ts", "package.json"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T9 — Add the admin:password command that prints the stored password value

## Place in the sequence

- **Blocked by:** T10 — auth public API (`produceStoredPasswordValue`) · **Blocks:** — · **Wave:** 5 — the `cli` surface; parallel with T11.
- **Lane:** shares `package.json` with T15 — serialized (T15 comes later anyway).

## Why (user story)

> **As a** Admin
> **I want** a new Admin password set in the server configuration to end every existing Admin session
> **So that** a leaked password or a stolen session stops working as soon as the site restarts with the new value
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

This task is the only supported way to turn a new password into the `ADMIN_PASSWORD_HASH` line.

## Inlined context

> | Invocation | `npm run admin:password` (runs `tsx scripts/admin-password.ts`) |
> | Where it runs | The Admin's own computer, from the repository checkout. It is not part of the standalone build and is never run on the VPS (sad.md §7) |
> | Arguments / flags | None. The password is **never** accepted as an argument or an environment variable, so it cannot end up in shell history or a process list |
> | Input | The new password, typed twice at an interactive terminal, without echo |
> | Network / database | None. The command reads no configuration and touches no database (sad.md §6 flow 7) |
>
> — `contracts/cli.md §Command admin:password, verbatim` · full text: [cli.md](../contracts/cli.md)

> | stdout | On success only: exactly one line `ADMIN_PASSWORD_HASH=<stored password value>` and a newline. Nothing else is ever written to stdout […] |
> | stderr | The two prompts, every refusal message, and the success hint |
>
> — `contracts/cli.md §Output, verbatim` · full text: [cli.md](../contracts/cli.md)

> | # | Branch | stderr (indicative) | stdout | Exit |
> |---|---|---|---|---|
> | O-1 | Standard input is not a terminal | «Потрібен інтерактивний термінал: пароль не можна передати через pipe чи файл.» | — | 1 |
> | O-2 | The two entries differ | «Паролі не збігаються. Нічого не створено.» | — | 1 |
> | O-3 | Shorter than 12 characters (incl. empty) | «Пароль має бути щонайменше 12 символів.» | — | 1 |
> | O-4 | Longer than 128 characters | «Пароль має бути не довше 128 символів.» | — | 1 |
> | O-5 | 12–128 characters, entries match | «Додайте цей рядок у конфігурацію сервера й перезапустіть сайт — до перезапуску діє попередній пароль.» | `ADMIN_PASSWORD_HASH=scrypt:16384:8:1:<salt>:<hash>` | 0 |
> | O-6 | Ctrl+C at a prompt | — | — | 130 |
>
> On every refusal the message names the rule that failed and never echoes the password or any part of it.
>
> — `contracts/cli.md §Outcomes, abridged (Source column dropped)` · full text: [cli.md](../contracts/cli.md)

> **Hard rule:** Outside a module, import **only** `@/modules/<module>`.
>
> — `CLAUDE.md §Code layout, abridged` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([cli.md](../contracts/cli.md) · [sad.md](../sad.md) §6 flow 7) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

CLI `admin:password` per [contracts/cli.md](../contracts/cli.md) — outcomes O-1…O-6 above; exit codes `0` / `1` / `130`; stdout carries only the success line.

## Acceptance criteria

### AC-12 — error

> **Given** the Admin prepares a new Admin password for the server configuration with the site's own command
> **When** the password is shorter than 12 characters
> **Then** the command refuses to produce the stored value and tells the Admin the password must be at least 12 characters long. Length is counted in letters and symbols as typed — a Cyrillic letter counts the same as a Latin one. A password longer than 128 characters is refused the same way, with the upper limit named; no part of an accepted password is ever silently ignored.
>
> — `spec.md §5, AC-12, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `scripts/admin-password.ts` — a pure `runAdminPassword({ isTTY, readSecret, stdout, stderr, produce })` → exit code, plus a thin `main()` that wires `process.stdin.isTTY`, a no-echo reader (raw-mode `readline`, strips only the final line ending), `process.stdout/stderr` and `produceStoredPasswordValue` from `@/modules/auth`; SIGINT → 130.
- [ ] `package.json` — `"admin:password": "tsx scripts/admin-password.ts"`.
- [ ] `scripts/admin-password.test.ts` — O-1…O-6 with fakes; a success case runs the real `produce` at low cost.

## Edge cases

| Case | Behaviour |
|---|---|
| Piped stdin | O-1, nothing read |
| 12 Cyrillic letters | O-5 |
| Password with leading/trailing spaces | kept; counted |
| Entries match but 11 chars | O-3, limit 12 named |
| Any refusal | stdout empty; password never echoed to either stream |
| Two runs, same password | two different values |

## Definition of Done

- [ ] Unit tests for O-1…O-6 pass, asserting stream, exit code, and that stdout is empty on every refusal.
- [ ] `npm run --silent admin:password` run by hand prints one `ADMIN_PASSWORD_HASH=scrypt:16384:8:1:…` line that `readAuthConfig` accepts.
- [ ] The script is not imported by anything under `src/` (not in the standalone build).
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
