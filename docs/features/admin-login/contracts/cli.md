---
status: Draft
owner: "Pavlo"
updated_at: "2026-11-28"
feature_size: "S"
surface: cli
version: "0.1.0"
---

# CLI contract — admin-login

> **Derived from:** [spec.md](../spec.md) US-06, AC-11, AC-12, §6 (password strength) · [sad.md](../sad.md) §4 (target surfaces), §5 (`scripts/admin-password.ts`), §6 flow 7, §7 (`npm run admin:password`), §8 Configuration · existing env schema [`src/shared/env/index.ts`](../../../../src/shared/env/index.ts) · drift report [api-sync-report.md](api-sync-report.md).

**Why this exists.** The Admin recovers or rotates access only through the server configuration (spec §1, US-06). This command is the one supported way to turn a new Admin password into the stored password value that goes into `ADMIN_PASSWORD_HASH`. It applies the same password rules the site uses, because it calls the `auth` module directly (sad.md §5).

**Scope of this contract.** `sad.md` declares `target_surfaces: [web-frontend, cli]`. The `web-frontend` surface consumes contracts and authors none; sign-in, sign-out and every Admin area action are server actions of the same app, so there is **no HTTP API** to describe (sad.md §4). The only external interface this feature authors is this command.

## Command `admin:password`

| Item | Value |
|---|---|
| Invocation | `npm run admin:password` (runs `tsx scripts/admin-password.ts`) |
| Where it runs | The Admin's own computer, from the repository checkout. It is not part of the standalone build and is never run on the VPS (sad.md §7) |
| Arguments / flags | None. The password is **never** accepted as an argument or an environment variable, so it cannot end up in shell history or a process list |
| Input | The new password, typed twice at an interactive terminal, without echo |
| Network / database | None. The command reads no configuration and touches no database (sad.md §6 flow 7) |
| Output language | Ukrainian, like the rest of the Admin area (CONTEXT «Admin area») |

### Input rules

- **Interactive terminal required.** If standard input is not a terminal (a pipe, a redirected file, CI), the command reads nothing and refuses.
- The password is read twice. The line ending that finishes each entry is not part of the password. Nothing else is trimmed or dropped: leading, trailing and inner spaces count (spec AC-12, «no part of an accepted password is ever silently ignored»).
- The password is normalized to Unicode NFC, then its length is counted in code points, as typed. A Cyrillic letter counts the same as a Latin one (spec AC-12, sad.md §5 domain).
- Accepted length: **12–128** characters inclusive (spec AC-12, §6). An empty entry is 0 characters and is refused as too short.

### Output

| Stream | Content |
|---|---|
| stdout | On success only: exactly one line `ADMIN_PASSWORD_HASH=<stored password value>` and a newline. Nothing else is ever written to stdout, so `npm run --silent admin:password >> <env file>` appends a valid line |
| stderr | The two prompts, every refusal message, and the success hint |

**Stored password value format** (sad.md §8 Configuration):

```
scrypt:<N>:<r>:<p>:<salt>:<hash>
```

- `<N>`, `<r>`, `<p>` — the scrypt cost parameters in decimal; the current values are `16384`, `8`, `1` (sad.md §4 choice 4).
- `<salt>` — fresh random bytes on every run, base64url without padding.
- `<hash>` — the scrypt output, base64url without padding.
- The value contains only `[A-Za-z0-9_:-]`. It has no `$`, which the Next.js env loader would expand as a variable, and no quotes are needed in an env file.
- The value carries its own parameters, so a value produced with other cost parameters still verifies (sad.md §7 scaling).
- Running the command twice with the same password gives two different values (new salt). Either one works, and putting a new one into the configuration ends every existing session after the restart (spec AC-11).

### Exit codes

| Code | Meaning |
|---|---|
| `0` | The stored password value was printed to stdout |
| `1` | Refused: no interactive terminal, the two entries differ, the password is shorter than 12 or longer than 128 characters. Nothing on stdout |
| `130` | Interrupted by the Admin (Ctrl+C) before a value was printed. Nothing on stdout |

### Outcomes

The meaning, the stream, the exit code and the named limit below are the contract. The exact Ukrainian wording is owned by the implementation; the text here shows the intended message.

| # | Branch (sad.md §6 flow 7) | stderr (indicative) | stdout | Exit | Source |
|---|---|---|---|---|---|
| O-1 | Standard input is not a terminal | «Потрібен інтерактивний термінал: пароль не можна передати через pipe чи файл.» | — | 1 | owner decision 2026-11-28 (api) |
| O-2 | The two entries differ | «Паролі не збігаються. Нічого не створено.» | — | 1 | flow 7 `alt` «entries differ» |
| O-3 | Shorter than 12 characters (incl. empty) | «Пароль має бути щонайменше 12 символів.» | — | 1 | AC-12, flow 7 `alt` «shorter than 12» |
| O-4 | Longer than 128 characters | «Пароль має бути не довше 128 символів.» | — | 1 | AC-12, flow 7 `alt` «longer than 128» |
| O-5 | 12–128 characters, entries match | «Додайте цей рядок у конфігурацію сервера й перезапустіть сайт — до перезапуску діє попередній пароль.» | `ADMIN_PASSWORD_HASH=scrypt:16384:8:1:<salt>:<hash>` | 0 | AC-12, flow 7 `else` + postcondition, AC-11 |
| O-6 | Ctrl+C at a prompt | — | — | 130 | owner decision 2026-11-28 (api) |

On every refusal the message names the rule that failed and never echoes the password or any part of it.

### Examples

Placeholder values only — not a real password or a real stored value.

```console
$ npm run --silent admin:password
Новий пароль Admin:
Повторіть пароль:
Додайте цей рядок у конфігурацію сервера й перезапустіть сайт — до перезапуску діє попередній пароль.
ADMIN_PASSWORD_HASH=scrypt:16384:8:1:<salt-base64url>:<hash-base64url>
$ echo $?
0
```

```console
$ npm run --silent admin:password
Новий пароль Admin:
Повторіть пароль:
Пароль має бути щонайменше 12 символів.
$ echo $?
1
```

```console
$ echo '<placeholder-password>' | npm run --silent admin:password
Потрібен інтерактивний термінал: пароль не можна передати через pipe чи файл.
$ echo $?
1
```

## What reads the printed value

The site reads `ADMIN_PASSWORD_HASH` through `getEnv()` (`src/shared/env`); the `auth` module's configuration reader parses the format above and marks auth «unavailable» when the value is missing or unreadable (spec AC-03, sad.md §4 choice 5). The reader and this command share one parser/serializer in `auth/domain`, so the two cannot disagree on the format.
