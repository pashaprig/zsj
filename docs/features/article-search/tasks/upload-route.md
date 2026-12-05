---
id: T16
title: "Receive the Word file in the guarded upload route handler"
layer: "ports"
deps: ["T13"]
blocks: ["T20"]
acs: ["AC-12", "AC-16", "AC-17"]
files_hint: ["src/app/admin/api/variants/[variantId]/articles/route.ts", "src/app/admin/api/_lib/upload.ts", "src/app/admin/api/upload-routes.int.test.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T16 — Receive the Word file in the guarded upload route handler

## Place in the sequence

- **Blocked by:** T13 — Upload a Word file into this session's preview and read the preview views · **Blocks:** T20 — Build the upload page (SCR-08) and link it from the list of Issues · **Wave:** 6.
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** to upload the Word file of one Language variant and see the articles the site found in it before anything is published
> **So that** I can correct a wrong split instead of publishing broken articles
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

This task is the one HTTP door for the Word file — checked for an Admin session before a byte is read.

## Inlined context

> Server actions accept at most 1 MB, so file uploads go to Admin route handlers that check the session before reading the body ([issue-create ADR-0005](../issue-create/adr/0005-receive-cover-uploads-in-route-handlers-that-check-the-session-first.md)).
>
> — `sad.md §2`, Technical constraints, verbatim · full text: [sad.md](../sad.md)

> | Authorization | […] the upload route returns through `adminRoute()` before reading the body; […] a request without a valid Admin session is refused and changes nothing (AC-16); the structural guard test covers every new Admin file |
>
> — `sad.md §8`, Authorization, abridged · full text: [sad.md](../sad.md)

> Addressed by the variant id, not the issue key, so a stale tab never uploads into a variant recreated under the same key (issue-create ADR-0006). A resend replaces the same one preview (AC-10), so no Idempotency-Key is needed. The uploaded file is never stored and its name is never logged (sad.md §8).
>
> — `contracts/openapi.yaml`, `uploadVariantFile` description, abridged · full text: [openapi.yaml](../contracts/openapi.yaml)

> **Existing code:** `src/app/admin/api/_lib/upload.ts` caps bodies at `UPLOAD_MAX_BYTES = 21 MB` for the Cover routes; this route needs a 10 MB cap — make the cap a parameter of `readUpload`, keeping 21 MB for the existing callers.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

- `POST /admin/api/variants/{variantId}/articles` (`operationId: uploadVariantFile`), `multipart/form-data` field `file`.
- `200` `PreviewCreated { preview: { variant_id, version, article_count, replaces } }`, header `Cache-Control: no-store`.
- `400` `validation_error`, `details.file.reason` ∈ `file_required | file_too_large | legacy_format | not_docx | unreadable | no_titles` (+ `format` ∈ `doc | rtf | odt` on `legacy_format`), or `details.body = malformed`.
- `401` `unauthorized` «Session ended» from `refuseRoute()` — body never read. `404` `not_found` «The variant does not exist». `500` `internal_error` «Internal error».

— `contracts/openapi.yaml`, operationId `uploadVariantFile`, abridged · full text: [openapi.yaml](../contracts/openapi.yaml)

## Acceptance criteria

### AC-12 — error

> **Given** the Admin is signed in
> **When** the Admin uploads a file that is not a Word document in the .docx format (an older .doc, .rtf or .odt file is rejected with a request to re-save it as .docx), cannot be read, is larger than 10 MB, or in which the site finds no article titles
> **Then** the site rejects it, tells the Admin which of these is the reason, and nothing changes in the variant
>
> — `spec.md §5, AC-12, verbatim` · full text: [spec.md](../spec.md)

### AC-16 — authorization

> **Given** a Visitor without an Admin session
> **When** they try to upload a Word file, see a preview, or publish or replace a variant
> **Then** the site refuses as for any Admin area action (admin-login AC-05), and nothing changes; articles in an unpublished preview are never visible to Readers — not in search, not on article pages, not in any list
>
> — `spec.md §5, AC-16, verbatim` · full text: [spec.md](../spec.md)

### AC-17 — cross-context (an Issue must exist first)

> **Given** the Admin is signed in, and Issue №12 or its Ukrainian Language variant has not been created yet
> **When** the Admin tries to upload articles for that variant
> **Then** the site does not accept the upload and tells the Admin to create the Issue and its variant with a cover first (roadmap step 3)
>
> — `spec.md §5, AC-17, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/app/admin/api/variants/[variantId]/articles/route.ts` — `export const POST` returning through `adminRoute(async (session) => …)` first; uuid parse → 404; `readUpload(req, 10 MB)`; `fileBytes(form, 'file')` absent → `file_required`; call `uploadVariantFile(session.id, variantId, bytes)` from `@/modules/ingest/server`; map errors with `toErrorResponse`; `json(…, status)` with `no-store`.
- [ ] `src/app/admin/api/_lib/upload.ts` — cap as a parameter; the over-cap refusal reads `file_too_large` for this route.
- [ ] Extend `src/app/admin/api/upload-routes.int.test.ts` with this route's cases.

## Edge cases

| Case | Behaviour |
|---|---|
| No cookie / cross-site Origin | 401, body not read |
| `Content-Length` 11 MB | 400 `file_too_large` without reading |
| Form without `file` | 400 `file_required` |
| `variantId` = `abc` | 404 |
| Use case throws an unexpected error | 500 with the fixed message; no file name logged |

## Definition of Done

- [ ] Route tests cover every Edge case row and the 200 shape
- [ ] `tests/admin-guard.test.ts` passes with the new route
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
