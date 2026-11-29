---
id: T12
title: "Wire the Admin use cases and the publish lock helper into the issues public API, run the Cover sweep at startup and log the Issue events"
layer: "wiring"
deps: ["T4", "T5", "T6", "T7", "T8", "T9", "T10", "T11"]
blocks: ["T13", "T14", "T16", "T19"]
acs: ["AC-01", "AC-10b"]
files_hint: ["src/modules/issues/index.ts", "src/modules/issues/infra/compose.ts", "src/instrumentation.ts", "src/modules/issues/issues-admin.int.test.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"     # measured: 42 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T12 — Wire the Admin use cases and the publish lock helper into the issues public API, run the Cover sweep at startup and log the Issue events

## Place in the sequence

- **Blocked by:** T4 — Process Covers with sharp one at a time: header check by content, then…, T5 — Keep Cover copies as version-named files under COVERS_DIR with atomic…, T6 — Implement the Drizzle IssueStore writes with held-number and per-langu…, T7 — Implement the Drizzle IssueListReader: year headings, the open year's…, T8 — Add the createIssue use case: collect every field and picture error, p…, T9 — Add the addVariant and replaceCover use cases with the files-then-data…, T10 — Add the delete rule to issues/domain and the deleteVariant use case th…, T11 — Add the variant state to issues/domain and the listIssues use case pro… · **Blocks:** T13 — Add the three upload route handlers that check the Admin session befor…, T14 — Add the guarded, never-cached Admin Cover route for list thumbnails of…, T16 — Build the list of Issues (SCR-01) with IssueRow and VariantCell, and t…, T19 — Build the delete confirmation page (SCR-05) with the guarded deleteVar… · **Wave:** 3 — after its last prerequisite (T4, T5, T6, T7, T8, T9, T10, T11).
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** to enter an Issue's year and its number within the year and add one or both of its Language variants, each with its Cover
> **So that** I can then upload the articles of those variants
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task turns the tested pieces into the one public API the Admin pages and article-search call.

## Inlined context

> └── index.ts       public API: use cases wired to infra, the issue-key helpers, the publish lock helper for article-search (ADR-0006)
> src/instrumentation.ts          also runs the Cover store's startup sweep
>
> — `sad.md §5, Internal decomposition, abridged` · full text: [sad.md](../sad.md)

> - Application log (journald), one line per event, no file names and no picture metadata: `issues.issue.created` / `issues.variant.added` / `issues.variant.deleted` (issue key, language), `issues.cover.processed` (milliseconds, input bytes, output bytes of both copies), `issues.cover.rejected` (reason), `issues.cover.sweep` (files removed at startup).
>
> — `sad.md §7, Monitoring, first bullet, verbatim` · full text: [sad.md](../sad.md)

> **Config / secrets:** read env only via `getEnv()` (`src/shared/env`); add every new var to the zod schema and `.env.example`. Never commit secrets.
>
> — `CLAUDE.md §Conventions, Config / secrets, verbatim` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Existing pattern:** `src/instrumentation.ts` already warms auth inside `register()` (nodejs runtime only) and logs errors as JSON, never throws — add the sweep the same way. `COVERS_DIR` is already in the env schema (sad.md §2). — `src/instrumentation.ts, abridged` · full text: [sad.md](../sad.md)

> | `issue`, its held numbers, `issue_variant` | Created by this feature's migrations; `issue_variant.published_at` starts NULL and is written only by article-search's publish, never cleared |
> | Cover lookup (cover-archive) | The port's signature is unchanged: `CoverFiles.version` / `read` (language, issue key, size). Its adapter in `issues/infra` looks up the variant id and `cover_version` in the database, then reads `COVERS_DIR/<variant id>/<version>-<size>.webp`; `version()` returns `cover_version` (not the file's size and modification time), which becomes the ETag; the public address never changes on a replacement. Files are never overwritten in place (ADR-0002) |
> | Publish (article-search) | One transaction that first locks the variant row by its id (`issues` exposes the helper); no row → refuse «the variant no longer exists» (AC-10b); else write the articles and `published_at`; slow work happens before this transaction (ADR-0006) |
>
> — `sad.md §5, Contract with the neighbouring features, rows 1–3, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-01 (US-01) — happy path

> **Given** the Admin is signed in and no Issue №11 of 2026 exists
> **When** the Admin creates Issue №11 of 2026 with its Russian Language variant and a Cover that meets AC-03
> **Then** the Admin sees Issue №11 of 2026 in the list of Issues with its Russian variant, its Cover and the state «no articles yet», and can go straight from there to uploading that variant's articles (article-search AC-10); Readers see nothing of it (AC-11)
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

### AC-10b (US-05) — cross-context (a preview of a deleted variant)

> **Given** the Admin has a preview of a variant's articles open (article-search AC-10), and that variant is deleted meanwhile — for example from another browser tab
> **When** the Admin tries to publish that preview
> **Then** the site refuses and tells the Admin that the variant no longer exists; no article of that preview becomes public, even if an Issue with the same year and number has been created again since
>
> — `spec.md §5, AC-10b, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `compose.ts`: build the Drizzle store/reader, `DiskCoverStore(getEnv().COVERS_DIR)`, the sharp processor, default `ArticleCounts`, `Clock`; log the §7 events from the composed wrappers — `infra/compose.ts`
- [ ] Export `createIssue`, `addVariant`, `replaceCover`, `deleteVariant`, `listIssues`, `readAdminCover(variantId, size)`, `withLockedVariant`, `sweepCovers` — `index.ts`
- [ ] Startup sweep in `register()` after `warmAuth`, errors logged as `issues.cover.sweep.failed` — `src/instrumentation.ts`
- [ ] End-to-end integration test on PGlite + `mkdtemp` COVERS_DIR — `src/modules/issues/issues-admin.int.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| sweep fails (disk unreadable) | logged, the app still boots |
| log lines | never contain the uploaded file name or metadata |
| `withLockedVariant` on a recreated key's old variant id | `NotFoundError` (AC-10b) |

## Definition of Done

**Task DoD:** An integration test on createTestDb() and a temporary COVERS_DIR creates an Issue through the composed public API and finds it in listIssues with its thumbnail readable, withLockedVariant is exported, and the startup sweep removes an orphan file.

- [ ] `issues-admin.int.test.ts` passes
- [ ] ESLint `no-restricted-imports` still green (only `@/modules/issues` used outside)
- [ ] `tests/smoke.test.ts` still green
- [ ] lint + typecheck clean
