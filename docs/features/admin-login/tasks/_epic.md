# Epic — admin-login

> **Spec:** [spec.md](../spec.md) · **Design:** [sad.md](../sad.md) · **Data model:** [data-model.md](../data-model.md) · **API:** [cli.md](../contracts/cli.md) (no HTTP API — sad.md §4) · **Screens:** [screens.md](../screens.md) · **ADRs:** [adr/](../adr/)

## Goal

Put the only lock on the Admin area: one Admin password opens a 7-day Admin session, «Вийти» and a new stored password value end sessions, and every Admin page **and action** checks the session itself (spec §2). Guessing is paused per address, and the public site keeps working even when sign-in is flooded or misconfigured. issue-create and article-search build behind the guard and `AdminForm` this epic delivers.

## Scope

- **In:** the `auth` module (domain / application / infra / public API), the `admin_session` table, the `admin:password` command (`cli`), the Admin guard + structural test + `/admin` headers, the sign-in page SCR-01, the Admin shell SCR-02 / SCR-04, `AdminForm` (SCR-03 draft states), the AC-06 public-site test and the sign-in flood load test.
- **Out:** several admins, roles or usernames; self-service password reset; changing the password inside the Admin area; two-factor sign-in; Reader accounts (spec §3). Notifying the Admin about a pause — spec §8 OQ-2 default: log only.

## Task map

```mermaid
flowchart LR
    T1["T1 password domain"] --> T5
    T2["T2 pause domain"] --> T5
    T3["T3 session rules domain"] --> T5
    T3 --> T6
    T4["T4 admin_session migration"] --> T8
    T5["T5 signIn use case"] --> T6["T6 checkSession and signOut"]
    T5 --> T7["T7 config, hasher, attempt store"]
    T5 --> T8["T8 session repository and cache"]
    T1 --> T7
    T6 --> T10["T10 wire auth public API"]
    T7 --> T10
    T8 --> T10
    T10 --> T9["T9 admin:password command"]
    T10 --> T11["T11 Admin guard"]
    T11 --> T12["T12 sign-in page SCR-01"]
    T11 --> T13["T13 Admin shell and sign-out"]
    T11 --> T14["T14 AdminForm draft"]
    T12 --> T13
    T12 --> T14
    T12 --> T15["T15 public-site and load tests"]
```

**Waves:** 1 — T1, T2, T3, T4 (parallel) · 2 — T5 · 3 — T6, T7, T8 (parallel) · 4 — T10 · 5 — T9, T11 (parallel) · 6 — T12 · 7 — T13, T14, T15 (parallel).

## Tasks

See [tracker.md](./tracker.md) for status. Machine contract: [tasks.json](../tasks.json).

| # | Task | Layer | Blocked by | DoD (short) |
|---|---|---|---|---|
| T1 | [Password policy + stored value format](./password-domain.md) | domain | — | 12–128 code points; format round-trip; malformed → null |
| T2 | [Address key + pause rules](./sign-in-pause-domain.md) | domain | — | every AC-07 counting rule; IPv4 / IPv6 /64 keys |
| T3 | [Session validity, cookie format, return target](./session-rules-domain.md) | domain | — | absolute 7 days; fingerprint; unsafe `next` → `/admin` |
| T4 | [admin_session migration](./admin-session-migration.md) | migration | — | applies and reverts; unique `token_hmac` |
| T5 | [Ports + signIn + produceStoredPasswordValue](./sign-in-use-case.md) | app | T1, T2, T3 | every flow-1 branch on fakes |
| T6 | [checkSession + signOut](./session-check-and-sign-out.md) | app | T3, T5 | valid / expired / none / unavailable; copy dies |
| T7 | [Optional env, config reader, scrypt hasher, attempt store](./auth-config-and-hasher.md) | infra | T1, T5 | unavailable reasons; hash/verify; limiter |
| T8 | [Session repository + cache + warm-up](./session-repository-and-cache.md) | infra | T4, T5 | int tests on PGlite; check never queries |
| T9 | [admin:password command](./admin-password-command.md) | ports | T10 | O-1…O-6; stdout only on success |
| T10 | [Wire auth public API + warm-up](./wire-auth-public-api.md) | wiring | T6, T7, T8 | end-to-end AC-10/AC-11 int test; check p95 ≤ 20 ms |
| T11 | [Admin guard + headers + structural test](./admin-guard.md) | ports | T10 | refusals; cross-origin; unguarded file fails CI |
| T12 | [Sign-in page SCR-01](./sign-in-page.md) | ui | T11 | every SCR-01 state; cookie + safe redirect |
| T13 | [Admin shell, «Вийти», SCR-02, SCR-04](./admin-shell-and-sign-out.md) | ui | T11, T12 | 404 only when signed in; sign-out kills copies |
| T14 | [AdminForm draft](./admin-form-draft.md) | ui | T11, T12 | draft saved/refilled; file chosen again |
| T15 | [Public-site + flood load tests](./public-site-and-load-tests.md) | tests | T12 | no `/admin` link; public p95 ≤ 1 s under flood |

## Risks / Hard rules

- **Every Admin page and action calls the guard first** (ADR-0002); a refused action does nothing and answers the same fixed `session_ended` / 401 for every action (AC-05). `src/proxy.ts` stays out of `/admin`.
- **No default for auth configuration** — missing/unreadable/short values mean «unavailable», never a substitute; the public site must still boot (AC-03, sad §4 choice 5).
- **Secrets never logged, committed or stored in the DB**; log lines carry no password, token, cookie or stored value (sad §2, §7).
- **One process** — the session cache and pause counters live in process memory on `globalThis` (sad §11); a second process needs them moved to the DB first.
- **Layering** — `domain` has no I/O; `application` receives ports; only `infra` touches Drizzle; outside the module import only `@/modules/auth`; Next.js APIs only in `src/app/` (CLAUDE.md).
- **Admin strings** only in `src/app/admin/_lib/strings.ts`, Ukrainian; never in `messages/*.json` (CLAUDE.md i18n exception).
- **Open:** spec §8 OQ-1 (real client address behind the VPS provider) is due before deploy, not before implement — local work assumes nginx is the only proxy.
