---
id: T5
title: "Keep Cover copies as version-named files under COVERS_DIR with atomic writes, removal and a startup sweep"
layer: "infra"
deps: ["T3"]
blocks: ["T12"]
acs: ["AC-08", "AC-09"]
files_hint: ["src/modules/issues/infra/disk-cover-store.ts", "src/modules/issues/infra/disk-cover-store.int.test.ts", "docs/features/cover-archive/tasks/cover-file-reader.md", "docs/features/cover-archive/tasks.json"]
owner: "Pavlo"
estimate: "M"
context_budget: "S"     # measured: 38 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T5 — Keep Cover copies as version-named files under COVERS_DIR with atomic writes, removal and a startup sweep

## Place in the sequence

- **Blocked by:** T3 — Add ConflictError with details to the shared errors and define the Adm… · **Blocks:** T12 — Wire the Admin use cases and the publish lock helper into the issues p… · **Wave:** 2 — after its last prerequisite (T3).
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** to upload a new Cover in place of a variant's current one, also after its articles are published
> **So that** I can fix a blurred or wrong Cover, and Readers see the corrected one everywhere
>
> — `spec.md §4, US-04, verbatim` · full text: [spec.md](../spec.md)

This task keeps exactly one live Cover pair per variant on disk, so a replacement swaps files without a broken moment and a delete leaves nothing behind.

## Inlined context

> **Chosen:** Option 1. Files live at `COVERS_DIR/<variant id>/<version>-full.webp` and `<version>-thumb.webp`; the variant row's `cover_version` names the live pair. A write puts the new pair down as temporary files and renames them, then commits the new version, then removes the previous pair; a delete commits first and removes the directory after. A crash at any point leaves at most unreferenced files, which the startup sweep removes; the database never points at a missing file. Naming by the variant id (never the issue key, never the uploaded name) keeps a recreated Issue from inheriting old files and keeps the uploaded name out of the path.
>
> — `adr/0002, Decision outcome, abridged` · full text: [ADR-0002](../adr/0002-keep-covers-as-version-named-files-on-the-vps-disk.md)

> | File storage | `COVERS_DIR/<variant id>/<version>-<size>.webp`; new files written as a temporary file and renamed; the database's `cover_version` decides which files are live; old and orphaned files removed after commit and by the startup sweep | [ADR-0002](adr/0002-keep-covers-as-version-named-files-on-the-vps-disk.md) |
>
> — `sad.md §8, File storage row, verbatim` · full text: [sad.md](../sad.md)

> | Cover durability | 0 Covers lost across deploys — after every deploy 100% of published variants' Covers open; backup at least once a day (at most 24 h of Cover changes lost on a server failure), mechanism per §8 | post-deploy smoke check; backup restore tested once before launch |
>
> — `spec.md §6, NFR table, Cover durability row, verbatim` · full text: [spec.md](../spec.md)

> | cover-archive planned its Cover file reader on fixed paths overwritten in place, with an ETag from the file's size and modification time (its sad.md Flow 7, task `cover-file-reader`) — that no longer matches the version-named files of ADR-0002 | Medium | cover-archive's `CoverFiles` implementation is the database-backed adapter of §5 (same port signature); update its Flow 7 and the `cover-file-reader` task before that task is built | Pavlo |
>
> — `sad.md §11, cover-archive risk row, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-08 (US-04) — happy path (replace a Cover)

> **Given** the Russian variant of Issue №11 of 2026 is published
> **When** the Admin replaces its Cover with a picture that meets AC-03
> **Then** within one minute Readers see the new Cover everywhere the variant's Cover appears (archive, search results, article pages; link previews on other sites refresh by those sites' own rules); the old Cover is no longer kept, and its old address now leads to the new Cover, so links and previews already shared keep showing a Cover; the variant's articles and their addresses do not change
>
> — `spec.md §5, AC-08, verbatim` · full text: [spec.md](../spec.md)

### AC-09 (US-05) — happy path (delete an unpublished variant or Issue)

> **Given** Issue №12 of 2026 has only a Ukrainian variant, and none of its articles are published
> **When** the Admin deletes that variant and confirms the warning that the Issue is deleted together with its last variant
> **Then** the Issue and its Cover are gone, Issue №12 of 2026 can be created again, and an unfinished preview of that variant's articles is discarded; if the Admin cancels the confirmation, nothing changes. An unpublished variant can likewise be deleted while the Issue's other variant is published: after confirming, only that variant and its Cover are gone, and the Issue stays with its published variant unchanged (the whole Issue still cannot be deleted, AC-10)
>
> — `spec.md §5, AC-09, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `DiskCoverStore(root)` implementing `CoverStore`: `write(variantId, version, { full, thumb })` writes `<version>-full.webp.tmp` then `rename`; `read(variantId, version, size)` → bytes | null; `removeVersion`; `removeVariant` (rm -r, missing = no-op) — `infra/disk-cover-store.ts`
- [ ] Reject any `variantId` / `version` that is not a UUID before building a path (no traversal)
- [ ] `sweep(live: { variantId, version }[])` removes every file and directory under the root not in `live`, plus leftover `.tmp` files; returns the count removed
- [ ] Integration tests in a `mkdtemp` directory — `disk-cover-store.int.test.ts`
- [ ] Rewrite cover-archive T6 (`cover-file-reader.md` + its `tasks.json` entry: title, dod, files_hint) so `CoverFiles` resolves (language, issue key) → variant id + `cover_version` through the DB, reads via this store, and `version()` returns `cover_version` — docs only, no cover-archive code

## Edge cases

| Case | Behaviour |
|---|---|
| crash between temp write and rename | only a `.tmp` file left; sweep removes it |
| replace: new version written, old still live until commit | both pairs exist briefly; old removed by the use case after commit |
| `read` of a missing version | `null`, never throws |
| `variantId` = `../etc` | rejected before any filesystem call |
| sweep with an empty `live` list | removes everything under the root (used only when no variant rows exist) |

## Definition of Done

**Task DoD:** Integration tests on a temporary COVERS_DIR show atomic version-named writes, reads by variant id and version, removal of a version and of a variant, and a sweep that removes only unreferenced files; cover-archive's cover-file-reader task is re-pointed at this store.

- [ ] `disk-cover-store.int.test.ts` passes
- [ ] cover-archive `cover-file-reader.md` and `tasks.json` T6 updated consistently
- [ ] lint + typecheck clean
