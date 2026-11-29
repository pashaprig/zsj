---
id: T6
title: "Implement the CoverFiles adapter: resolve (language, issue key) to the variant id and cover_version, read through the disk Cover store"
layer: "infra"
deps: ["T4"]
blocks: ["T7"]
acs: ["AC-10"]
files_hint: ["src/modules/issues/infra/cover-files.ts", "src/modules/issues/infra/cover-files.int.test.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "S"
status: "blocked"
step: "external — needs issue-create T5 (disk Cover store) and T7 (variant lookup) committed; then set todo"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T6 — Implement the CoverFiles adapter: resolve (language, issue key) to the variant id and cover_version, read through the disk Cover store

## Place in the sequence

- **Blocked by:** T4 — Issue page and Cover use cases · **Blocks:** T7 — wire issues public API · **Wave:** 3, parallel with T5.
- **External blocker (resolved by issue-create's design):** Covers are owned by `issues` and live at `COVERS_DIR/<variant id>/<version>-<size>.webp` (issue-create ADR-0002). This adapter uses issue-create's `createDiskCoverStore` (its T5) and reads `issue_variant` (its T1/T7). Set `status: todo` once both are committed.
- **Lane:** own lane.
- **Re-pointed by issue-create T5:** the earlier plan — fixed paths overwritten in place, an ETag from the file's size and modification time (cover-archive sad.md Flow 5 / Flow 7) — no longer matches ADR-0002. The version now comes from the database's `cover_version`.

## Why (user story)

> **As an** Admin
> **I want** a variant to appear in the archive the moment I publish its articles, and its Cover to update when I replace it
> **So that** I never need a separate step to show an issue to Readers
>
> — `spec.md §4, US-07, verbatim` · full text: [spec.md](../spec.md)

This task makes a replaced Cover produce a new version tag, so the 60 s cache lets it through.

## Inlined context

> Files live at `COVERS_DIR/<variant id>/<version>-full.webp` and `<version>-thumb.webp`; the variant row's `cover_version` names the live pair. A write puts the new pair down as temporary files and renames them, then commits the new version, then removes the previous pair […] Naming by the variant id (never the issue key, never the uploaded name) keeps a recreated Issue from inheriting old files and keeps the uploaded name out of the path.
>
> — `issue-create adr/0002, Decision outcome, abridged` · full text: [ADR-0002](../../issue-create/adr/0002-keep-covers-as-version-named-files-on-the-vps-disk.md)

> | Cover lookup (cover-archive) | The port's signature is unchanged: `CoverFiles.version` / `read` (language, issue key, size). Its adapter in `issues/infra` looks up the variant id and `cover_version` in the database, then reads `COVERS_DIR/<variant id>/<version>-<size>.webp`; `version()` returns `cover_version` (not the file's size and modification time), which becomes the ETag; the public address never changes on a replacement. Files are never overwritten in place (ADR-0002) |
>
> — `issue-create sad.md §5, Contract with the neighbouring features, Cover lookup row, verbatim` · full text: [issue-create sad.md](../../issue-create/sad.md)

> **Hard rule:** read env only via `getEnv()` (`src/shared/env`).
>
> — `CLAUDE.md §Conventions, Config / secrets, abridged` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** read issue-create's `sad.md` / `data-model.md` / ADR-0002 for the Cover layout. Do not guess a path scheme.

## Data delta

No DB changes. Reads `issue` and `issue_variant` (`id`, `language`, `cover_version`, `published_at`), created by issue-create.

## API contract

Internal — no API surface. Implements `CoverFiles` (T4): `version(lang, key, size)` → the Published variant's `cover_version` when its file exists, else `null`; `read(...)` → the bytes of `<version>-<size>.webp`, or `null`.

## Acceptance criteria

### AC-10 — cross-context (publishing and Cover changes reach the archive)

> *Checked at roadmap step 5 (article-search), which brings the publishing and replacing actions.*
>
> **Given** the Admin publishes the Ukrainian variant of Issue №12 of 2026 (article-search AC-14), later replaces its Cover (issue-create AC-08), and later replaces its articles with a corrected set (article-search AC-15)
> **When** a Reader browses the Ukrainian archive and opens that Issue page after each of these steps
> **Then** the variant's tile and Issue page appear at the same moment its articles become readable — never before, and never while the Admin only has a preview; within one minute of the Cover replacement the archive and the Issue page show the new Cover; after the articles are replaced the Issue page lists only the new set of articles in the paper's order
>
> — `spec.md §5, AC-10, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/modules/issues/infra/cover-files.ts` — `createCoverFiles(db, coverStore)`: (language, issue key) → the Published variant's id and `cover_version` (one query over `issue_year_number_high_uq` + `issue_variant_issue_language_uq`), then `coverStore.read(variantId, version, size)`; `version()` returns `cover_version`.
- [ ] `cover-files.int.test.ts` — `createTestDb()` + `seedIssue` + a `mkdtemp` COVERS_DIR: a replaced Cover gives a new version tag; an unpublished or missing variant gives `null`; a missing file gives `null`.

## Edge cases

| Case | Behaviour |
|---|---|
| Cover replaced (new `cover_version`) | `version` differs from before; the old pair is removed after commit |
| variant exists but is not Published | `null` — looks exactly like a missing one (AC-07) |
| file missing for a Published variant | `null` (the use case answers not-found) |
| key/size producing `..` | impossible after strict parse; the store refuses a non-UUID variant id or version |

## Definition of Done

- [ ] integration test: replaced Cover → new version tag; unpublished / missing variant and missing file → `null`
- [ ] lint + typecheck + test + build clean
