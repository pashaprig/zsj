---
updated_at: "2026-11-28"
contract: cli.md
contract_form: cli   # from sad.md target_surfaces [web-frontend, cli]; web-frontend consumes, authors no contract
---

# API sync report — admin-login

> Contract: [cli.md](cli.md) · Sources: [data-model.md](../data-model.md), [sad.md](../sad.md) §4/§5/§6 flow 7/§7/§8, [spec.md](../spec.md) §4/§5/§6, [`src/shared/env/index.ts`](../../../../src/shared/env/index.ts).

**Interface kind.** Read from `sad.md` frontmatter `target_surfaces: [web-frontend, cli]` (not re-derived). `cli` → `contracts/cli.md`. `web-frontend` authors no contract: sign-in, sign-out and Admin area actions are in-process server actions, no public HTTP API (sad.md §4). No async flow → no `events.md`.

**Data-model link.** `data-model.md` is present, but the command reads and writes no table: its only output is the configuration value `ADMIN_PASSWORD_HASH`, which by design never lives in the database (data-model.md «Not persisted, by design»). Field origins therefore point to the env schema and sad.md §8.

## A. Field origins

| schema_path | origin | confidence |
|---|---|---|
| `admin:password` invocation | sad.md §7 (`npm run admin:password`), §5 (`scripts/admin-password.ts`) | high |
| input.password (twice, no echo) | sad.md §5 cli line, §6 flow 7 steps 2–3 | high |
| input.password length 12–128, NFC, code points | spec AC-12, §6 strength row; sad.md §5 domain, flow 7 | high |
| input.password no trimming | spec AC-12 «no part … silently ignored» | high |
| input interactive-terminal rule | owner decision 2026-11-28 during `api` (gap G-1) | high |
| stdout `ADMIN_PASSWORD_HASH=` line | sad.md §5 cli line, flow 7 last `else`; existing schema — `src/shared/env/index.ts` `ADMIN_PASSWORD_HASH` | high |
| stored value format `scrypt:<N>:<r>:<p>:<salt>:<hash>` | sad.md §8 Configuration (separator changed `$` → `:` on 2026-11-28, finding F-1) | high |
| stored value `<N>/<r>/<p>` = 16384/8/1 | sad.md §4 choice 4 | high |
| stored value base64url encoding | owner decision 2026-11-28 (F-1); sad.md §8 | high |
| salt length | not in any input — left to implement (`node:crypto randomBytes`) | medium |
| exit codes 0 / 1 / 130 | owner decision 2026-11-28 during `api` (gap G-2) | high |
| stdout/stderr split | owner decision 2026-11-28 during `api` (gap G-2) | high |
| output language Ukrainian | owner decision 2026-11-28 during `api` (gap G-3); CONTEXT «Admin area» | high |
| O-5 success hint (restart needed) | sad.md flow 7 postcondition, flow 5 note; spec AC-11 «until the restart the previous value stays in force» | medium |

## B. Drift checklist

1. **Command ↔ data-model** *(core)* — ✓ The command touches no entity by design; it produces the configuration value the `auth` config reader consumes (`ADMIN_PASSWORD_HASH` in the existing env schema). Maps to US-06; no orphan.
2. **Error code ↔ repo error definition** *(core)* — ✓ A CLI reports through exit codes, not `AppError` codes. The repo has no exit-code registry (`scripts/db-migrate.ts` only throws); `0/1/130` are this contract's proposal, confirmed by the owner. No HTTP error codes are introduced. For later features: a refused Admin route handler uses the existing `UnauthorizedError` (`unauthorized`, 401) via `toErrorResponse` (sad.md §5 contract table) — present in `src/shared/errors`.
3. **Validation ↔ constraint** *(core)* — ✓ after fix. 12–128 code points matches spec AC-12 and §6 exactly. The env schema today has `ADMIN_PASSWORD_HASH: min(1)` — looser than the format; sad.md §4 choice 5 already moves the strict check into the `auth` config reader (the schema line becomes optional). Not drift; `tasks` must carry it.
   - **F-1 (fixed in source, owner-approved):** sad.md §8 defined the value as `scrypt$<N>$<r>$<p>$<salt b64>$<hash b64>`. The Next.js env loader (`@next/env` → dotenv-expand) expands `$…` inside `.env*` values — checked locally: the value is read as `scrypt6384`, with or without quotes. That would have made a correct password unusable in local development and from any `.env` file beside the standalone server. Resolution: separator `:` and base64url (no `$ / + =`); sad.md §8 updated in a separate `design:` commit.
4. **Contract ↔ sequence** *(supporting)* — ✓ Every `alt` branch of sad.md flow 7 has an outcome: entries differ → O-2, shorter than 12 → O-3, longer than 128 → O-4, 12–128 → O-5. Its postcondition (effective after restart, flow 5) is the O-5 hint.

## C. Back-feed (coverage)

| Item | Covered by |
|---|---|
| US-06 | the command (O-5) + flow 5 restart (outside this contract) |
| AC-12 (too short, too long, Cyrillic = Latin, nothing ignored) | Input rules, O-3, O-4 |
| AC-11 (new value ends sessions after restart) | Output — «two runs give two values», O-5 hint |
| spec §6 password-strength row | Input rules |
| US-01…US-05, US-07, AC-01…AC-10 | web-frontend server actions — no external contract (sad.md §4); covered by `screens` / `tasks` |

**Gaps found and resolved** (no AC or flow branch defined them; the owner decided during this run):

- **G-1** — non-interactive standard input: refuse, exit 1 (O-1).
- **G-2** — exit codes and streams: `0 / 1 / 130`; stdout carries only the value line.
- **G-3** — output language: Ukrainian.
- **G-4** — «entries differ» has a flow 7 branch but no AC — already flagged by `sequences` (sad.md §6 flags); accepted, covered by the command's unit test.

None of G-1…G-3 changes a user-visible outcome on the site, so no spec AC was added; `plan-tests` should still give O-1 and O-6 a test.

## Follow-ups

- `spectral lint` does not apply (no OpenAPI document).
- `tasks`: env schema line → optional (sad.md §4 choice 5); one shared parser/serializer of the stored value in `auth/domain`; `admin:password` npm script.
