---
id: T13
title: "Add the three upload route handlers that check the Admin session before reading the body and map results to the contract"
layer: "ports"
deps: ["T12"]
blocks: ["T17", "T18", "T20"]
acs: ["AC-04", "AC-06", "AC-12", "AC-13"]
files_hint: ["src/app/admin/api/_lib/upload.ts", "src/app/admin/api/issues/route.ts", "src/app/admin/api/issues/[key]/variants/[language]/route.ts", "src/app/admin/api/variants/[variantId]/cover/route.ts", "src/app/admin/api/upload-routes.int.test.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"     # measured: 54 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T13 — Add the three upload route handlers that check the Admin session before reading the body and map results to the contract

## Place in the sequence

- **Blocked by:** T12 — Wire the Admin use cases and the publish lock helper into the issues p… · **Blocks:** T17 — Build the Create Issue form (SCR-02) on AdminForm with two CoverPicker…, T18 — Build the Add variant form (SCR-03) and the Replace Cover form (SCR-04…, T20 — Add the feature integration tests: nothing kept without a session, not… · **Wave:** 4 — after its last prerequisite (T12).
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** to enter an Issue's year and its number within the year and add one or both of its Language variants, each with its Cover
> **So that** I can then upload the articles of those variants
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task is the HTTP door to create, add and replace — and the reason a Visitor's picture is never kept.

## Inlined context

> **Chosen:** Option 1. Each upload is a route handler under `src/app/admin/` whose first line is `requireAdminAction()`; on refusal it answers `refuseRoute()` without touching the body. Next, a declared length over 21 MB (two 10 MB Covers plus the fields) is refused unread; only then is the multipart body parsed. nginx allows 21 MB on these three paths and keeps 1 MB elsewhere. The forms (client components on `AdminForm`) hold the chosen pictures in the page and send them with `fetch`, so a refusal returns to a form that still has its pictures; `AdminForm` counts a route's 401 as `session_ended`.
>
> — `adr/0005, Decision outcome, abridged` · full text: [ADR-0005](../adr/0005-receive-cover-uploads-in-route-handlers-that-check-the-session-first.md)

> admin-login contract ([its sad.md §5](../admin-login/sad.md)): every Admin page calls `requireAdminPage` first, every Admin action and route handler calls `requireAdminAction` first (a route refuses with `refuseRoute()`); every Admin form that writes is built on `AdminForm`; `tests/admin-guard.test.ts` fails CI when a file under `src/app/admin/` skips the guard.
>
> — `sad.md §2, Technical constraints, admin-login contract, verbatim` · full text: [sad.md](../sad.md)

> **AuthZ/AuthN impact:** five new Admin area actions — create an Issue, add a Language variant, replace a Cover, delete a variant or Issue, see the list of Issues — each checks the Admin session on its own, not only the page that offers it (admin-login AC-05, CONTEXT invariant). A file sent without a valid Admin session is never kept (AC-12, AC-13). Unpublished Covers are never served to Readers, whatever address is tried (AC-11).
>
> — `spec.md §6.1, AuthZ/AuthN impact, verbatim` · full text: [spec.md](../spec.md)

> | Error handling | `ValidationError`, `NotFoundError` (also «the variant no longer exists»), `UnauthorizedError` and the new `ConflictError` (409: Issue exists, language already has a variant, published variant cannot be deleted); upload routes answer a typed result — wrong fields with their rules, each rejected picture with its reason, the conflicting issue key — never a stack trace or a raw database error | CLAUDE.md, here |
>
> — `sad.md §8, Error handling row, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

- `POST /admin/api/issues` (`createIssue`), multipart `year`, `number`, `languages[]`, `cover_uk`, `cover_ru` → `201 IssueCreated` · `400` · `401` · `409 issue_exists + holder_key` · `500`.
- `POST /admin/api/issues/{key}/variants/{language}` (`addVariant`), multipart `cover` → `201 VariantAdded` · `400` · `401` · `404` · `409 language_taken + variant_id` · `500`.
- `PUT /admin/api/variants/{variantId}/cover` (`replaceCover`), multipart `cover` → `200 CoverReplaced` · `400` · `401` · `404` · `500`.
- `401 SessionEnded` = `{ error: { code: unauthorized, message: Session ended } }`; body over 21 MB → `400 validation_error { details: { body: body_too_large } }`; `500` never carries a stack trace or file name.

— `contracts/openapi.yaml, operationIds createIssue / addVariant / replaceCover + components.responses, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

## Acceptance criteria

### AC-04 (US-01) — domain invariant (one Issue per year and number)

> **Given** Issue №11 of 2026 already exists
> **When** the Admin creates Issue №11 of 2026 again — including by sending the same form twice in a row or resending it after a slow response
> **Then** exactly one Issue №11 of 2026 exists; the site tells the Admin that this Issue already exists and offers to open it, to add its missing variant or replace a Cover there; the Cover picture chosen in the rejected form is applied nowhere — the Admin chooses it again in the existing Issue. A double issue takes both its numbers: while №7–8 of 2026 exists, neither №7 nor №8 of 2026 can be created, and the other way round — the site names the existing Issue that already holds the number
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

### AC-06 (US-02) — domain invariant (one variant per language)

> **Given** Issue №11 of 2026 already has a Russian Language variant
> **When** the Admin tries to add another Russian variant to it
> **Then** the site blocks it, explains that an Issue has only one variant per language, and offers to replace that variant's Cover instead
>
> — `spec.md §5, AC-06, verbatim` · full text: [spec.md](../spec.md)

### AC-12 (US-01, US-02, US-03, US-04, US-05) — authorization

> **Given** a Visitor without an Admin session
> **When** they try to create an Issue, add a Language variant, replace a Cover, delete a variant or an Issue, or see the list of Issues
> **Then** the site refuses as for any Admin area action (admin-login AC-05): nothing changes, no Admin data is shown, and a picture they sent is not kept anywhere
>
> — `spec.md §5, AC-12, verbatim` · full text: [spec.md](../spec.md)

### AC-13 (US-01) — error (session expired while sending a Cover)

> **Given** the Admin session expired while the Admin was sending the form to create an Issue with a Cover
> **When** the Admin signs in again
> **Then** nothing was created; the form opens again with the year, number and chosen languages as the Admin entered them, and the Admin chooses the Cover picture again — the site never keeps a file sent without a valid Admin session (refines admin-login AC-09 for files)
>
> — `spec.md §5, AC-13, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Shared helper: `guardUpload(req)` → `requireAdminAction()` first (refuse → `refuseRoute()`), then `Content-Length` > 21 MB → 400 `body_too_large`, then `req.formData()`; `respond(err)` via `toErrorResponse` — `src/app/admin/api/_lib/upload.ts`
- [ ] Create handler: read fields + `cover_uk` / `cover_ru` as bytes, call `createIssue`, 201 with snake_case body — `api/issues/route.ts`
- [ ] Add-variant handler (`POST`) and replace-Cover handler (`PUT`) — their `route.ts` files
- [ ] `export const dynamic = 'force-dynamic'`; responses `no-store`
- [ ] Route tests: no cookie / foreign origin → 401 and the body stream never read; 21 MB+1 declared → 400; happy paths; 409 shapes — `api/upload-routes.int.test.ts`
- [ ] Confirm `tests/admin-guard.test.ts` passes on the new route files

## Edge cases

| Case | Behaviour |
|---|---|
| no Admin session, valid multipart | 401, `formData()` never called, nothing stored |
| valid session, request from another site | 401 (same-origin check) |
| missing `Content-Length` (chunked) | parse with a 21 MB counting limit; over → 400 `body_too_large` |
| `languages` repeated twice with the same value | treated as one language |
| unexpected exception (sharp crash) | 500 `internal_error`, no stack trace, no file name |

## Definition of Done

**Task DoD:** Route tests show each handler answers 401 without reading the body when the session or origin fails, 400 body_too_large on a declared length over 21 MB, and 201/200/400/404/409 with the contract's envelope otherwise.

- [ ] `upload-routes.int.test.ts` passes
- [ ] `tests/admin-guard.test.ts` passes with the new files
- [ ] handler returns the spec'd outcome for AC-04, AC-06, AC-12, AC-13
- [ ] lint + typecheck clean
