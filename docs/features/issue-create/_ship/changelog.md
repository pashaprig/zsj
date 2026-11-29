# Changelog — issue-create

## issue-create — the Admin creates Issues and their Language variants with Covers

**What:** In the Admin area («Номери»), the Admin can now:
- create an Issue by its year and number, including a double issue «№7–8»;
- give the Issue a Ukrainian and/or Russian Language variant, each with its Cover;
- add the second variant later;
- replace a Cover at any time;
- delete a variant, or the whole Issue, while none of its articles are published.

The list of Issues is grouped by year, newest year first, and shows each variant's state («Ще без статей» and others). Nothing
created here is visible to Readers. An Issue appears on the public site only when its articles are published (article-search).

**Why:** Every reading feature — the cover archive, search results, article pages — hangs off an Issue, and until now there was no
way to create one ([spec](../spec.md) §1). The key decisions:
- Issues and Covers belong to the `issues` module ([ADR-0001](../adr/0001-own-issues-and-covers-in-the-issues-module.md)).
- Covers are kept as two version-named WebP copies on the VPS disk; the uploaded original is discarded
  ([ADR-0002](../adr/0002-keep-covers-as-version-named-files-on-the-vps-disk.md),
  [ADR-0004](../adr/0004-deliver-covers-as-1600-and-560-pixel-webp-copies.md)).
- Covers are processed in-process with sharp, one at a time, which fits the 1 GB server
  ([ADR-0003](../adr/0003-process-covers-in-process-with-sharp-one-at-a-time.md)).
- Uploads go through route handlers that check the Admin session before reading the body, so a file sent without a session is
  never kept ([ADR-0005](../adr/0005-receive-cover-uploads-in-route-handlers-that-check-the-session-first.md)).
- Delete and publish lock the variant row so they cannot cross
  ([ADR-0006](../adr/0006-serialize-delete-and-publish-by-locking-the-variant-row.md)).

**How to use:** Sign in at `/admin` and open «Номери» (`/admin/issues`). Choose «Створити номер», enter the year and number, tick
the languages, and choose a JPEG, PNG or WebP Cover for each language: up to 10 MB, longer side 600–6 000 px. The forms send to the
routes in [openapi.yaml](../contracts/openapi.yaml):
- `POST /admin/api/issues` creates an Issue (the `createIssue` operation);
- `POST /admin/api/issues/{key}/variants/{language}` adds a variant (`addVariant`);
- `PUT /admin/api/variants/{variantId}/cover` replaces a Cover (`replaceCover`).

A refusal answers `400 validation_error` with the field or picture reason, or `409 conflict` with `issue_exists`,
`language_taken`, etc. For example, «2026-11» already existing → `409`, `details.holder_key = "2026-11"`.

**Operational notes:**
- Migration: `drizzle/0002_create_issue.sql` adds the Issue and Language-variant tables. It is applied on deploy with
  `npm run db:migrate`, after `0001_create_admin_session` from admin-login. It reverts cleanly with `npm run db:down`
  (`drizzle/down/0002_create_issue.down.sql`).
- Config: `COVERS_DIR` must be an absolute path **outside** the deploy directory that survives deploys. The Cover copies live
  there as `<variant id>/<cover version>-{full,thumb}.webp`. Include it in the daily backup (spec §6 Cover durability). At startup
  the site removes Cover files no variant refers to; it never empties the directory and never touches anything that is not a
  variant folder.
- Native dependency: sharp loads native libvips at startup. On Windows, the standalone build did not copy libvips' DLLs, and the
  site failed to boot. The Linux VPS build is not checked yet — verify at the deploy step (roadmap step 6). See
  [fix record](../_fixes/2026-11-29-cross-bundle-errors.md), Follow-ups.
- Rollback: `npm run db:down` (drops the Issue tables) + revert the deploy. The files under `COVERS_DIR` can then be deleted. Before
  articles exist (article-search), nothing public depends on them.

**Acceptance criteria delivered:** AC-01 through AC-13, including AC-10b: create, add, replace and delete with their refusals;
one Issue per year and number; one variant per language; the list of Issues; nothing public before publishing; every action
guarded by the Admin session; nothing kept after an expired session. AC-11's public side is pinned by tests. The public archive
pages that show it arrive with cover-archive.

**Verified on 2026-11-29** against the production build (`npm run build` + `npm start`, Postgres via PGlite):
- AC-01: created Issue №11 of 2026 → `201`, two WebP copies on disk.
- AC-05: added the Ukrainian variant → `201`.
- AC-08: replaced the Cover → `200`, only the new copies remain.
- AC-02: number `abc` → `400`, `number_format`.
- AC-03: HTML renamed `.jpg` → `400`, `unsupported_type`.
- AC-04: duplicate №11 → `409`, `issue_exists`.
- AC-06: second Russian variant → `409`, `language_taken`.
- AC-12: requests without a session → `401`, nothing stored; the Admin Cover route answers `401` without a session.
- AC-07: the list shows «№11, 2026» and «№7–8, 2026».

The refusals answered `500` until fix `aa6f75c` ([record](../_fixes/2026-11-29-cross-bundle-errors.md)). AC-09 (delete) was
covered by tests only in this run.
