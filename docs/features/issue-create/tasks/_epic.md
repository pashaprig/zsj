# Epic — issue-create

> **Spec:** [spec.md](../spec.md) · **Design:** [sad.md](../sad.md) · **Data model:** [data-model.md](../data-model.md) · **API:** [openapi.yaml](../contracts/openapi.yaml) · **Screens:** [screens.md](../screens.md) · **ADRs:** [adr/](../adr/)

## Goal

The Admin registers each new Issue — year and number(s), one or both Language variants, a Cover per variant — in a couple of minutes without a developer, adds the missing variant later, replaces a Cover at any time and deletes an unpublished variant or Issue (spec §2). Every Issue, variant and Cover is unique and correct under double sends and two tabs, Covers are kept only as the two copies the site makes, and nothing reaches Readers before article-search publishes the variant's articles.

## Scope

- **In:** the write side of the `issues` module (three tables, Issue draft and Cover rules, create / add / replace / delete / list use cases, sharp processing, the disk Cover store, the publish lock helper), the three Admin upload routes and the Admin Cover route, the Admin Issue screens SCR-01…SCR-05 plus the SCR-07 link, the `ConflictError` with `details`, and the `AdminForm` upload mode. `target_surfaces: [web-frontend]` — the `ui` layer is present; the domain/infra/app/ports layers are the server side of the same Next.js container (sad.md §4).
- **Out:** editing year or number, deleting or unpublishing a published variant, taking the Cover from a PDF, cover-only Issues in the archive, the two magazines, bulk import (spec §3). Also out of this epic: the public archive and the public Cover route (cover-archive), article upload / preview / publish and the real `ArticleCounts` (article-search), and the deploy inputs of sad.md §7 — nginx 21 MB limit, the linux `sharp` binary check, the `COVERS_DIR` backup (roadmap step 6).

## Task map

```mermaid
flowchart LR
    T1["T1 migration: Issue tables"]
    T2["T2 domain: draft + Cover rules"]
    T3["T3 app: ConflictError + ports"]
    T4["T4 infra: sharp processor"]
    T5["T5 infra: disk Cover store"]
    T6["T6 infra: IssueStore writes"]
    T7["T7 infra: list reader"]
    T8["T8 app: createIssue"]
    T9["T9 app: addVariant + replaceCover"]
    T10["T10 app: deleteVariant"]
    T11["T11 app: listIssues"]
    T12["T12 wiring: public API + sweep"]
    T13["T13 ports: upload routes"]
    T14["T14 ports: Admin Cover route"]
    T15["T15 ui: AdminForm + CoverPicker"]
    T16["T16 ui: SCR-01 list"]
    T17["T17 ui: SCR-02 create"]
    T18["T18 ui: SCR-03/04"]
    T19["T19 ui: SCR-05 delete"]
    T20["T20 tests: feature"]
    T2 --> T4
    T3 --> T4
    T3 --> T5
    T1 --> T6
    T3 --> T6
    T1 --> T7
    T3 --> T7
    T2 --> T8
    T3 --> T8
    T2 --> T9
    T3 --> T9
    T3 --> T10
    T3 --> T11
    T4 --> T12
    T5 --> T12
    T6 --> T12
    T7 --> T12
    T8 --> T12
    T9 --> T12
    T10 --> T12
    T11 --> T12
    T12 --> T13
    T12 --> T14
    T12 --> T16
    T13 --> T17
    T15 --> T17
    T13 --> T18
    T15 --> T18
    T12 --> T19
    T13 --> T20
    T14 --> T20
    T16 --> T20
    T19 --> T20
```

**Execution waves** (topological layers of the DAG; tasks within a wave run in parallel unless they share a lane):

- **Wave 1:** T1, T2, T3, T15
- **Wave 2:** T4, T5, T6, T7, T8, T9, T10, T11
- **Wave 3:** T12
- **Wave 4:** T13, T14, T16, T19
- **Wave 5:** T17, T18, T20

**Lanes:** `src/app/admin/_lib/strings.ts` is shared by T15–T19, so `implement` serializes the UI tasks in one lane; T1 is the migration lane; `tests/helpers/seed-issues.ts` links T1 and T20 (already ordered by the DAG).

## Tasks

See [tracker.md](./tracker.md) for status. Machine contract: [tasks.json](../tasks.json).

| # | Task | Layer | Blocked by | DoD (short) |
|---|---|---|---|---|
| [T1](./t1-issue-tables-migration.md) | Declare the Issue tables in Drizzle, promote the staged create_issue migration with its down, add the seed helpers | migration | — | The promoted create_issue migration applies and reverts cleanly on createTestDb(), and an integration test shows the held-number PK and the per-language unique key reject duplicates. |
| [T2](./t2-issue-draft-and-cover-rules.md) | Add the Issue draft rules and the Cover input and output rules to issues/domain | domain | — | Unit tests show parseIssueDraft returns every wrong field with its rule code and checkCoverHeader returns the AC-03 reason for each rejected picture header. |
| [T3](./t3-conflict-error-and-admin-ports.md) | Add ConflictError with details to the shared errors and define the Admin ports of issues with in-memory fakes | app | — | toErrorResponse maps ConflictError to 409 with code conflict and copies details, and unit tests show the in-memory IssueStore fake refuses a held number and a taken language like the database does. |
| [T4](./t4-sharp-cover-processor.md) | Process Covers with sharp one at a time: header check by content, then upright sRGB WebP copies within the byte caps | infra | T2, T3 | Tests with the real sharp on the sample pictures show each rejected header's reason, upright sRGB metadata-free WebP copies within 1600 px/300 KB and 560 px/60 KB, and that the queue never runs two Covers at once. |
| [T5](./t5-disk-cover-store.md) | Keep Cover copies as version-named files under COVERS_DIR with atomic writes, removal and a startup sweep | infra | T3 | Integration tests on a temporary COVERS_DIR show atomic version-named writes, reads by variant id and version, removal of a version and of a variant, and a sweep that removes only unreferenced files; cover-archive's cover-file-reader task is re-pointed at this store. |
| [T6](./t6-issue-store-repository.md) | Implement the Drizzle IssueStore writes with held-number and per-language uniqueness and the variant row lock | infra | T1, T3 | Integration tests on createTestDb() show a double create yields one Issue and a 409 naming the holder, a second variant of one language is refused, a published variant cannot be deleted, deleting the last variant removes the Issue and frees its numbers, and withLockedVariant on a deleted id is NotFound. |
| [T7](./t7-issue-list-reader.md) | Implement the Drizzle IssueListReader: year headings, the open year's Issues with variants, a variant by id and the live Cover refs | infra | T1, T3 | Integration tests on createTestDb() show the year headings newest first, the open year's Issues ordered by number_high descending with their variants, variantById, and liveCovers listing every (variant id, cover_version). |
| [T8](./t8-create-issue-use-case.md) | Add the createIssue use case: collect every field and picture error, pre-check held numbers, process Covers, insert in one transaction | app | T2, T3 | Unit tests with the in-memory fakes show createIssue returns all field and picture errors together and writes nothing, answers a held number with issue_exists and the holder key without processing, and on a lost race removes the copies it wrote. |
| [T9](./t9-add-variant-and-replace-cover-use-cases.md) | Add the addVariant and replaceCover use cases with the files-then-database order and cleanup on refusal | app | T2, T3 | Unit tests with the in-memory fakes show addVariant refuses a taken language with language_taken before processing and on a lost race, and replaceCover keeps the current Cover on any refusal and removes the old version only after the new one is committed. |
| [T10](./t10-delete-variant-use-case.md) | Add the delete rule to issues/domain and the deleteVariant use case that removes the Cover files after commit | app | T3 | Unit tests show deleteVariant returns issueDeleted true for the last variant, refuses a published variant with variant_published, answers a missing variant with not_found, and removes the Cover directory only after the store commits. |
| [T11](./t11-list-issues-use-case.md) | Add the variant state to issues/domain and the listIssues use case producing the IssueList view | app | T3 | Unit tests show listIssues returns years newest first, the requested year open when it has Issues (else the newest), rows by higher number newest first, and per language none, no_articles or published with its count. |
| [T12](./t12-wire-admin-issues-api.md) | Wire the Admin use cases and the publish lock helper into the issues public API, run the Cover sweep at startup and log the Issue events | wiring | T4, T5, T6, T7, T8, T9, T10, T11 | An integration test on createTestDb() and a temporary COVERS_DIR creates an Issue through the composed public API and finds it in listIssues with its thumbnail readable, withLockedVariant is exported, and the startup sweep removes an orphan file. |
| [T13](./t13-upload-route-handlers.md) | Add the three upload route handlers that check the Admin session before reading the body and map results to the contract | ports | T12 | Route tests show each handler answers 401 without reading the body when the session or origin fails, 400 body_too_large on a declared length over 21 MB, and 201/200/400/404/409 with the contract's envelope otherwise. |
| [T14](./t14-admin-cover-route.md) | Add the guarded, never-cached Admin Cover route for list thumbnails of any variant | ports | T12 | Route tests show the Admin Cover route answers 401 without a session, 404 for an unknown variant, bad size or missing file, and 200 image/webp with Cache-Control no-store for a signed-in Admin, also for an unpublished variant. |
| [T15](./t15-admin-form-upload-and-cover-picker.md) | Extend AdminForm to send to upload routes with fetch and build the CoverPicker that keeps a chosen picture across refusals | ui | — | Component tests show AdminForm maps an upload route's 401 to session_ended keeping typed fields but no file, maps 400 details onto fields and pictures, and CoverPicker keeps its picture across a refusal and shows the browser pre-check reason. |
| [T16](./t16-issue-list-page.md) | Build the list of Issues (SCR-01) with IssueRow and VariantCell, and the «Номери» link on the Admin start page (SCR-07) | ui | T12 | Render tests show SCR-01 in its default, empty, success, error, thumbnail-missing and redirect states per the manifest, with no delete action on a published cell and closed years rendered as links without Covers. |
| [T17](./t17-create-issue-page.md) | Build the Create Issue form (SCR-02) on AdminForm with two CoverPickers sending to POST /admin/api/issues | ui | T13, T15 | Component tests show SCR-02 in its default, picture chosen, pending, validation fields, validation picture, conflict, error, session ended and success states per the manifest. |
| [T18](./t18-add-variant-and-replace-cover-pages.md) | Build the Add variant form (SCR-03) and the Replace Cover form (SCR-04) | ui | T13, T15 | Component tests show SCR-03 and SCR-04 in every state of the manifest, including the conflict state that offers replacing the existing variant's Cover and the replace form keeping the current Cover on refusal. |
| [T19](./t19-delete-confirmation-page.md) | Build the delete confirmation page (SCR-05) with the guarded deleteVariant server action | ui | T12 | Tests show the server action refuses without a session, returns the DeleteVariantResult shapes, and the page renders the only-variant, one-of-two and refused-published states per the manifest. |
| [T20](./t20-issue-create-feature-tests.md) | Add the feature integration tests: nothing kept without a session, nothing public before publishing, and the create and list latency targets | tests | T13, T14, T16, T19 | Integration tests show every Issue action without a session leaves the database and COVERS_DIR unchanged, a created variant is unpublished and reachable only through the guarded Admin Cover route, create with a 10 MB Cover stays under 5 s and the list with 600 Issues under 1 s. |

## Risks / Hard rules

- **Every new Admin action checks the session on its own** — pages `requireAdminPage`, routes and actions `requireAdminAction()` first; upload routes before reading the body; `tests/admin-guard.test.ts` must stay green (spec §6.1, sad.md §2, ADR-0005).
- **A file sent without a valid Admin session is never kept; unpublished Covers are never served to Readers** (spec §6.1, AC-11, AC-12, AC-13).
- **Files first, then the database, then remove the old files; never overwrite a Cover in place** (ADR-0002).
- **One Cover processed at a time; 36 MP / 10 MB limits; header read before decoding** (ADR-0003).
- **Delete, replace-Cover and publish lock the variant row; publish addresses the variant by id** (ADR-0006). The lock wait itself cannot be exercised on PGlite — one manual check on a Neon branch before launch (sad.md §11).
- **Outside a module import only `@/modules/<module>`; only `infra/` touches Drizzle; Admin strings only in `src/app/admin/_lib/strings.ts`** (CLAUDE.md).
- **cover-archive coupling:** cover-archive T5 and T6 are `blocked` on this epic's tables. T1 unblocks T5 (shared `tests/helpers/seed-issues.ts`); T5 here rewrites cover-archive's `cover-file-reader` task so its `CoverFiles` adapter reads `cover_version` through the DB and this epic's disk store (sad.md §11).
