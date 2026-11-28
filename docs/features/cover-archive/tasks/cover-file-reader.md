---
id: T6
title: "Implement the CoverFiles reader over COVERS_DIR with a file-derived version tag"
layer: "infra"
deps: ["T4"]
blocks: ["T7"]
acs: ["AC-10"]
files_hint: ["src/modules/issues/infra/cover-files.ts", "src/modules/issues/infra/cover-files.int.test.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "S"
status: "blocked"
step: "external — needs issue-create's design: Cover layout under COVERS_DIR and the module that owns Covers"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T6 — Implement the CoverFiles reader over COVERS_DIR with a file-derived version tag

## Place in the sequence

- **Blocked by:** T4 — Issue page and Cover use cases · **Blocks:** T7 — wire issues public API · **Wave:** 3, parallel with T5.
- **External blocker:** the Cover file layout (stored path column vs fixed path) and its owning module (`issues` or `ingest`) are decided by `/sdd:design issue-create`. If Covers land in `ingest`, read the file through `@/modules/ingest` instead of `fs` here. Then set `status: todo`.
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** a variant to appear in the archive the moment I publish its articles, and its Cover to update when I replace it
> **So that** I never need a separate step to show an issue to Readers
>
> — `spec.md §4, US-07, verbatim` · full text: [spec.md](../spec.md)

This task makes a replaced Cover produce a new version tag, so the 60 s cache lets it through.

## Inlined context

> S->>F: reads the version of the Cover file (changes when the Admin replaces it) […] Flow 5 takes the Cover version from the file itself (no stored version column); revisit if the Cover owner (§11) moves Covers off the VPS disk.
>
> — `sad.md §6, Flow 5 + Flagged, abridged` · full text: [sad.md](../sad.md)

> Which module owns Covers is still open […]; this SAD assumes the Cover file reader lives in `issues` | Medium | Resolved by `/sdd:design issue-create`; if Covers land in `ingest`, the `issues` read path gets the file through `ingest`'s public `index.ts` while the publication check stays in `issues`
>
> — `sad.md §11, Cover ownership risk, abridged` · full text: [sad.md](../sad.md)

> **Hard rule:** read env only via `getEnv()` (`src/shared/env`).
>
> — `CLAUDE.md §Conventions, Config / secrets, abridged` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** read issue-create's `sad.md` / `data-model.md` for the real Cover layout. Do not guess a path scheme.

## Data delta

No DB changes. (Cover reference column, if issue-create chooses one, is read by T5's `findPublishedVariant`.)

## API contract

Internal — no API surface. Implements `CoverFiles` (T4): `version(lang, key, size)` → weak ETag from file size + mtime, or `null` when missing; `read(...)` → bytes or `null`.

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

- [ ] `src/modules/issues/infra/cover-files.ts` — `createCoverFiles(coversDir)` resolving the path by issue-create's layout; reject anything that resolves outside `coversDir`.
- [ ] `cover-files.int.test.ts` — temp dir: write, read version, overwrite in place, version changes; missing file → `null`.

## Edge cases

| Case | Behaviour |
|---|---|
| file overwritten in place with new bytes | `version` differs from before |
| file missing for a Published variant | `null` (the use case answers not-found) |
| key/size producing `..` | impossible after strict parse; the resolver still refuses paths outside `coversDir` |

## Definition of Done

- [ ] integration test: overwrite → new version tag; missing → `null`
- [ ] lint + typecheck + test + build clean
