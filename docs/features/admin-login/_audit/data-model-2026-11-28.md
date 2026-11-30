# Audit — data-model admin-login (2026-11-28)

**Size / route:** S + quick (from `.size` / `.route`). **Mode:** greenfield. No table exists in the repo yet, and this feature creates the first one.

## Staged migrations

The migrations are staged. They are **not yet in the live `drizzle/` tree**; `implement` promotes them.

| Staged pair | Creates |
|---|---|
| `docs/features/admin-login/migrations/01_create_admin_session.up.sql` + `.down.sql` | table `admin_session`, `admin_session_token_hmac_uq` (UNIQUE), `admin_session_expires_at_idx` |

**Promote-time hint.** The live tree is drizzle-kit sequential: `drizzle/0000_init.sql` is the only entry in `drizzle/meta/_journal.json`, so the next tag is about `0001`. `implement` assigns the real number at promotion, because another feature (for example issue-create) may promote first. Promotion steps:
1. Declare `adminSession` in `src/modules/auth/infra/schema.ts` (the snippet is in `data-model.md`) and re-export it from `src/shared/db/schema.ts`.
2. Run `npm run db:generate -- --name create_admin_session`. drizzle-kit writes the forward SQL and updates the journal and snapshot. Keep the generated file as the live one.
3. Copy the staged `.down.sql` to `drizzle/down/NNNN_create_admin_session.down.sql`. Its name must match the generated tag, because `rollbackLast` looks the file up by tag.

**Verification done at this stage:**
- `drizzle-kit export` on the `data-model.md` snippet prints the same DDL as the staged `.up.sql`. The only difference is that the export omits `IF NOT EXISTS`.
- On PGlite 0.6, the staged up ran twice (idempotent), the UNIQUE index refused a duplicate `token_hmac`, the down ran twice, and the up ran again cleanly.

## Conventions followed / deviations

- **Followed:** drizzle-kit forward SQL plus a hand-written down pair (architecture map §Conventions); app-generated UUIDv7 PK; business rules in `domain/`, so no `CHECK`, trigger or DB `DEFAULT` (cover-archive precedent); `timestamptz`; snake_case.
- **New convention set here (owner decision 2026-11-28):** singular table names (`admin_session`), matching cover-archive's proposed `issue`, `issue_variant` and `article`. **Divergence to note:** sad.md (§4 choice 1, §5, §6 flags, C4 L2) and feature ADR-0001 write `admin_sessions`. They describe the same table; data-model.md is the source of truth for the identifier. A wording fix in those documents is optional and not done here.
- **Staged SQL vs drizzle-kit output:** the staged file adds `IF NOT EXISTS` (data-model's safety rule). drizzle-kit does not, and the generated file wins at promotion. Migrations run once in CI/CD, so the difference does not matter.
- **Index naming:** `<table>_<cols>_uq` / `_idx`, the same pattern as the cover-archive proposal.

## Decisions taken in this stage

- **Clean-up of dead rows** (sad.md §6 flag left this to data-model): every successful sign-in deletes the rows with `expires_at <= now`. Rows with an old password fingerprint expire within 7 days and are removed the same way. Owner decision 2026-11-28.
- **No `created_at` / `updated_at`.** `signed_in_at` is the creation time, and rows are never updated.
- **`text` for the two HMACs** (base64url, 43 characters), not `bytea`. The repo has no binary-column precedent, and `text` keeps the Drizzle declaration native.

## Breaking-change decompositions

None. It is a new table on an empty schema.

## Seeds

None. There is no bootstrap or lookup data: the password and the secret live in the server configuration, never in the DB. The test fixtures are listed in `data-model.md` and use no personal data.

## Drift

None. `src/modules/auth/{domain,application,infra}` are still empty, so there is no domain type to compare with. Run `/sdd:data-model admin-login --drift-only` after `implement` if wanted.

## Self-check (4 mandatory)

| Check | Result |
|---|---|
| Naming matches the repo convention | pass — snake_case, singular (decided here as the first table; it matches the cover-archive proposal) |
| Down reversibility | pass — 1 CREATE TABLE → DROP TABLE; 2 CREATE INDEX → 2 DROP INDEX |
| FK indexes | pass (vacuous) — no foreign keys |
| Convention adherence | pass — no CHECK, trigger or DB DEFAULT; app-generated UUIDv7; the deviations are listed above |

## Open / TBD

None in `data-model.md`. Spec §8 open question 2 (notify the Admin about pauses) does not touch the schema, because the pauses are not persisted.

**Next stage:** `api admin-login`. It is not skipped on the quick route: the feature adds a CLI command (`npm run admin:password`) and public module signatures (`requireAdminPage`, `requireAdminAction`, `requireSameOrigin`, the `session_ended` result), so the N/A condition «no contract change» does not hold.
