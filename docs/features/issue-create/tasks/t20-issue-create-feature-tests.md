---
id: T20
title: "Add the feature integration tests: nothing kept without a session, nothing public before publishing, and the create and list latency targets"
layer: "tests"
deps: ["T13", "T14", "T16", "T19"]
blocks: []
acs: ["AC-11", "AC-12"]
files_hint: ["tests/issue-create.int.test.ts", "tests/issue-create-latency.int.test.ts", "tests/helpers/seed-issues.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "S"     # measured: 38 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T20 — Add the feature integration tests: nothing kept without a session, nothing public before publishing, and the create and list latency targets

## Place in the sequence

- **Blocked by:** T13 — Add the three upload route handlers that check the Admin session befor…, T14 — Add the guarded, never-cached Admin Cover route for list thumbnails of…, T16 — Build the list of Issues (SCR-01) with IssueRow and VariantCell, and t…, T19 — Build the delete confirmation page (SCR-05) with the guarded deleteVar… · **Blocks:** — · **Wave:** 5 — after its last prerequisite (T13, T14, T16, T19).
- **Lane:** shares `tests/helpers/seed-issues.ts` with T1 — serialized.

## Why (user story)

> **As a** Reader
> **I want** the site to show me an Issue's variant — its Cover, number and articles — only once its articles are published
> **So that** every Cover I see leads to articles, and I never stumble on an empty or unfinished issue
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

This task proves end to end that the Admin's work stays private until publishing and that the forms meet their time targets.

## Inlined context

> **AuthZ/AuthN impact:** five new Admin area actions — create an Issue, add a Language variant, replace a Cover, delete a variant or Issue, see the list of Issues — each checks the Admin session on its own, not only the page that offers it (admin-login AC-05, CONTEXT invariant). A file sent without a valid Admin session is never kept (AC-12, AC-13). Unpublished Covers are never served to Readers, whatever address is tried (AC-11).
>
> — `spec.md §6.1, AuthZ/AuthN impact, verbatim` · full text: [spec.md](../spec.md)

> | Latency p95 — create an Issue or add a variant with a Cover up to 10 MB, from sending to the Issue shown in the list | ≤ 5 s | timed in the integration environment on a 10 MB sample picture; server timing on the VPS at launch |
> | Latency p95 — list of Issues | ≤ 1 s from opening the list to the newest year shown with its Covers, with 600 Issues (every issue since 2002) | timed in the browser on the integration environment with 600 Issues; server timing on the VPS |
>
> — `spec.md §6, NFR table, two latency rows, verbatim` · full text: [spec.md](../spec.md)

> - **How verify:** tests on the sample pictures …; an integration test that an upload without a session leaves `COVERS_DIR` and the database unchanged; timed on the VPS while the worst allowed Cover is processed, with public pages under load and the process memory watched; the post-deploy smoke check; the backup restore tested once before launch.
>
> — `sad.md §10, QG-2 How verify, abridged` · full text: [sad.md](../sad.md)

**Scope note:** the public half of AC-11 (archive, search and the public Cover route answering «page not found» for an unpublished variant) is cover-archive's T5/T12/T13 (`publishedIn`, `/covers/...`). This task asserts the issue-create half: `published_at` is NULL on everything created here and no unguarded address serves its Cover. — `sad.md §6, Critical flow 6, abridged` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

- Exercises `createIssue`, `addVariant`, `replaceCover`, `getAdminCover` (all `401` without a session) and the `deleteVariant` server action (`SESSION_ENDED`).

— `contracts/openapi.yaml, all operations, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

## Acceptance criteria

### AC-11 (US-06) — cross-context (nothing public before the articles)

> **Given** Issue №12 of 2026 has a Ukrainian variant with its Cover, and none of its articles are published
> **When** a Reader browses the archive, searches, or opens an address that would belong to that Issue, variant or Cover picture
> **Then** the Reader sees nothing of it — no archive tile, no Cover, and «page not found» for its addresses; its Cover and number appear only together with its articles, at the moment they are published (article-search AC-14). Each language stands on its own: one variant being published reveals nothing about the other
>
> — `spec.md §5, AC-11, verbatim` · full text: [spec.md](../spec.md)

### AC-12 (US-01, US-02, US-03, US-04, US-05) — authorization

> **Given** a Visitor without an Admin session
> **When** they try to create an Issue, add a Language variant, replace a Cover, delete a variant or an Issue, or see the list of Issues
> **Then** the site refuses as for any Admin area action (admin-login AC-05): nothing changes, no Admin data is shown, and a picture they sent is not kept anywhere
>
> — `spec.md §5, AC-12, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] No-session matrix: each of the four routes + the delete action + the list page, with a multipart body including a picture → DB row counts and `COVERS_DIR` listing unchanged — `tests/issue-create.int.test.ts`
- [ ] After an authorised create: variants have `published_at IS NULL`; `/admin/covers/<id>/thumb` without a cookie → 401
- [ ] Timed: create with a generated 10 MB Cover ≤ 5 s; `listIssues` + render of SCR-01 with `seedIssueScale` (600 Issues) ≤ 1 s — `tests/issue-create-latency.int.test.ts`
- [ ] Extend `seedIssueScale` only if the list test needs Cover files for the open year — `tests/helpers/seed-issues.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| expired session cookie (not missing) | same as missing: 401, nothing kept |
| slow CI runner | latency tests report timings; thresholds as spec §6, flagged not silently raised |

## Definition of Done

**Task DoD:** Integration tests show every Issue action without a session leaves the database and COVERS_DIR unchanged, a created variant is unpublished and reachable only through the guarded Admin Cover route, create with a 10 MB Cover stays under 5 s and the list with 600 Issues under 1 s.

- [ ] `issue-create.int.test.ts` and `issue-create-latency.int.test.ts` pass
- [ ] `npm test`, lint, typecheck and build green
