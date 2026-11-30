---
id: T4
title: "Declare the admin_session table and promote its staged migration pair"
layer: "migration"
deps: []
blocks: ["T8"]
acs: ["AC-10", "AC-11"]
files_hint: ["docs/features/admin-login/migrations/01_create_admin_session.up.sql", "docs/features/admin-login/migrations/01_create_admin_session.down.sql", "src/modules/auth/infra/schema.ts", "src/shared/db/schema.ts", "drizzle/"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T4 — Declare the admin_session table and promote its staged migration pair

## Place in the sequence

- **Blocked by:** — · **Blocks:** T8 — session repository and in-process cache · **Wave:** 1 — schema only; parallel with the domain tasks T1–T3.
- **Lane:** migration lane (serialized by `implement` with any other feature's migration).

## Why (user story)

> **As a** Admin
> **I want** to end my Admin session with one click
> **So that** nobody else can use the Admin area from this browser
>
> — `spec.md §4, US-03, verbatim` · full text: [spec.md](../spec.md)

«A session exists exactly while its record exists»: this table is what «Вийти» deletes and what a new stored password value invalidates.

## Inlined context

> **Chosen:** Option 1. «A session exists exactly while its record exists» is one idea instead of two (a sealed cookie plus a denylist), so sign-out, expiry clean-up and «which sessions are open» are all plain row operations […]. The session secret keys the token HMAC and the password fingerprint, so a database dump cannot be turned into a working cookie […].
>
> — `adr/0001-keep-admin-sessions-as-server-records-behind-an-opaque-cookie.md §Decision outcome, abridged` · full text: [ADR-0001](../adr/0001-keep-admin-sessions-as-server-records-behind-an-opaque-cookie.md)

> **Conventions followed.** PostgreSQL through Drizzle; the table is declared in `src/modules/auth/infra/schema.ts` and re-exported from `src/shared/db/schema.ts`. drizzle-kit generates `drizzle/NNNN_<name>.sql`, and a hand-written `drizzle/down/NNNN_<name>.down.sql` is added beside it […]. Business rules live in `domain/` […], so the table has no `CHECK`, trigger or DB `DEFAULT` […]. Table and column names are snake_case and **singular** […]. sad.md and ADR-0001 write `admin_sessions`; those mentions describe this same table.
>
> — `data-model.md §intro, Conventions followed, abridged` · full text: [data-model.md](../data-model.md)

> ```ts
> import { index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
>
> export const adminSession = pgTable(
>   'admin_session',
>   {
>     id: uuid('id').primaryKey(),
>     tokenHmac: text('token_hmac').notNull(),
>     passwordFingerprint: text('password_fingerprint').notNull(),
>     signedInAt: timestamp('signed_in_at', { withTimezone: true }).notNull(),
>     expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
>   },
>   (t) => [
>     uniqueIndex('admin_session_token_hmac_uq').on(t.tokenHmac),
>     index('admin_session_expires_at_idx').on(t.expiresAt),
>   ],
> );
> ```
>
> — `data-model.md §Entities, Drizzle declaration, verbatim` · full text: [data-model.md](../data-model.md)

> **Hard rule:** Migrations run in CI/CD, never at app boot. […] then hand-write the pair `drizzle/down/<tag>.down.sql` (drizzle-kit is forward-only).
>
> — `CLAUDE.md §Conventions, DB, abridged` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([data-model.md](../data-model.md) · [ADR-0001](../adr/0001-keep-admin-sessions-as-server-records-behind-an-opaque-cookie.md)) and follow it. Do not guess.

## Data delta

| Column | Type | Constraints | Change |
|---|---|---|---|
| `id` | uuid | PK, app-generated (UUIDv7) | added |
| `token_hmac` | text | NOT NULL, UNIQUE (`admin_session_token_hmac_uq`) | added |
| `password_fingerprint` | text | NOT NULL | added |
| `signed_in_at` | timestamptz | NOT NULL | added |
| `expires_at` | timestamptz | NOT NULL, index `admin_session_expires_at_idx` | added |

Staged pair: [`01_create_admin_session.up.sql`](../migrations/01_create_admin_session.up.sql) / [`01_create_admin_session.down.sql`](../migrations/01_create_admin_session.down.sql) → promoted to `drizzle/NNNN_create_admin_session.sql` + `drizzle/down/NNNN_create_admin_session.down.sql` (`NNNN` = the next number drizzle-kit assigns).

— `data-model.md §Entities + §Indexes, table admin_session, abridged` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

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

This task provides only the storage both ACs rely on; the behaviour is asserted in T6, T8 and T10.

## Checklist

- [ ] `src/modules/auth/infra/schema.ts` — the `adminSession` declaration above, verbatim.
- [ ] `src/shared/db/schema.ts` — re-export `adminSession`.
- [ ] `npm run db:generate -- --name create_admin_session`; diff the generated SQL against the staged up file (drizzle-kit omits `IF NOT EXISTS` — that is the only allowed difference).
- [ ] `drizzle/down/NNNN_create_admin_session.down.sql` — from the staged down file (drop both indexes, then the table).
- [ ] Remove nothing from `docs/features/admin-login/migrations/` (the staged pair stays as the design record).

## Edge cases

| Case | Behaviour |
|---|---|
| Two inserts with the same `token_hmac` | second fails on `admin_session_token_hmac_uq` |
| Down then up again | table re-created empty; every open session is lost (accepted, noted in the down file) |
| Another feature's migration generated in between | `implement` serializes migration tasks; regenerate if the journal moved |

## Definition of Done

- [ ] Staged migration is promoted to `drizzle/`, `createTestDb()` applies it, and `npm run db:down` reverts it cleanly (no table, no indexes left).
- [ ] An integration test inserts a row with a duplicate `token_hmac` and gets a unique violation.
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
