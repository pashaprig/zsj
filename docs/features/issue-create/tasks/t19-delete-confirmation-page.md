---
id: T19
title: "Build the delete confirmation page (SCR-05) with the guarded deleteVariant server action"
layer: "ui"
deps: ["T12"]
blocks: ["T20"]
acs: ["AC-09", "AC-10", "AC-12"]
files_hint: ["src/app/admin/issues/[key]/[lang]/delete/page.tsx", "src/app/admin/issues/[key]/[lang]/delete/actions.ts", "src/app/admin/issues/[key]/[lang]/delete/delete-page.test.tsx", "src/app/admin/_lib/strings.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"     # measured: 53 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T19 — Build the delete confirmation page (SCR-05) with the guarded deleteVariant server action

## Place in the sequence

- **Blocked by:** T12 — Wire the Admin use cases and the publish lock helper into the issues p… · **Blocks:** T20 — Add the feature integration tests: nothing kept without a session, not… · **Wave:** 4 — after its last prerequisite (T12).
- **Lane:** shares `src/app/admin/_lib/strings.ts` with T15; shares `src/app/admin/_lib/strings.ts` with T16; shares `src/app/admin/_lib/strings.ts` with T17; shares `src/app/admin/_lib/strings.ts` with T18 — serialized.

## Why (user story)

> **As an** Admin
> **I want** to delete a Language variant or a whole Issue, after confirming, as long as none of its articles are published
> **So that** I can fix a wrong year, number or language by recreating it before anything goes public
>
> — `spec.md §4, US-05, verbatim` · full text: [spec.md](../spec.md)

This task is the explicit confirmation step the Admin passes before anything is deleted.

## Inlined context

> Address: `/admin/issues/<key>/<lang>/delete`. `requireAdminPage` first. A **page of its own** (not a dialog) … The form is an `AdminForm` around the `deleteVariant(variantId)` server action.
> | default — the only variant | … h1 «Видалити №12, 2026?», a `destructive` `Alert`: «Це остання версія номера — номер буде видалено разом з нею та її обкладинкою. Рік і номер звільняться.», «Так, видалити номер» … and «Скасувати» (→ SCR-01 at the Issue). |
> | default — one of two | … h1 «Видалити українську версію №11, 2026?», text «Буде видалено лише цю версію та її обкладинку. Російська версія не зміниться.», «Так, видалити версію» and «Скасувати». |
> | refused — published | `DeleteVariantResult` `conflict / variant_published` … → SCR-01 `error` with the refusal. Opening this page for a published variant renders the refusal in place of the question, with only «До номерів» … |
> | error — gone | `not_found` … → SCR-01 `error` «Цієї версії вже немає». Opening the page for a missing variant → Admin «page not found». |
> | session ended | `SESSION_ENDED` → SCR-08 (expired); after signing in the Admin is back at this page, and nothing was deleted. |
> | success | `ok` → SCR-01 `success`: «Видалено №12, 2026» (`issueDeleted: true`) or «Видалено українську версію №11, 2026». |
>
> — `screens.md SCR-05, address + state table, abridged` · full text: [screens.md](../screens.md)

> ```ts
> type DeleteVariantResult =
>   | { ok: true; issueDeleted: boolean }                   // issueDeleted: it was the last variant (AC-09)
>   | { ok: false; code: 'conflict'; reason: 'variant_published' } // AC-10
>   | { ok: false; code: 'not_found' }                       // already gone, e.g. another tab
>   | SessionEnded;                                          // AC-12
> ```
>
> — `contracts/api-sync-report.md §C, DeleteVariantResult, verbatim` · full text: [api-sync-report.md](../contracts/api-sync-report.md)

> admin-login contract ([its sad.md §5](../admin-login/sad.md)): every Admin page calls `requireAdminPage` first, every Admin action and route handler calls `requireAdminAction` first (a route refuses with `refuseRoute()`); every Admin form that writes is built on `AdminForm`; `tests/admin-guard.test.ts` fails CI when a file under `src/app/admin/` skips the guard.
>
> — `sad.md §2, Technical constraints, admin-login contract, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. (A server action, not an HTTP endpoint: `deleteVariant(variantId)` → `DeleteVariantResult` above.)

## Acceptance criteria

### AC-09 (US-05) — happy path (delete an unpublished variant or Issue)

> **Given** Issue №12 of 2026 has only a Ukrainian variant, and none of its articles are published
> **When** the Admin deletes that variant and confirms the warning that the Issue is deleted together with its last variant
> **Then** the Issue and its Cover are gone, Issue №12 of 2026 can be created again, and an unfinished preview of that variant's articles is discarded; if the Admin cancels the confirmation, nothing changes. An unpublished variant can likewise be deleted while the Issue's other variant is published: after confirming, only that variant and its Cover are gone, and the Issue stays with its published variant unchanged (the whole Issue still cannot be deleted, AC-10)
>
> — `spec.md §5, AC-09, verbatim` · full text: [spec.md](../spec.md)

### AC-10 (US-05) — domain invariant (published variants stay)

> **Given** the Russian variant of Issue №11 of 2026 has published articles, or its articles are being published at this moment
> **When** the Admin tries to delete that variant or the whole Issue
> **Then** the site refuses, explains that a variant with published articles cannot be deleted because Readers' links to its articles must keep working, and nothing changes
>
> — `spec.md §5, AC-10, verbatim` · full text: [spec.md](../spec.md)

### AC-12 (US-01, US-02, US-03, US-04, US-05) — authorization

> **Given** a Visitor without an Admin session
> **When** they try to create an Issue, add a Language variant, replace a Cover, delete a variant or an Issue, or see the list of Issues
> **Then** the site refuses as for any Admin area action (admin-login AC-05): nothing changes, no Admin data is shown, and a picture they sent is not kept anywhere
>
> — `spec.md §5, AC-12, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Server action: `requireAdminAction()` first → `SESSION_ENDED`; call `deleteVariant` from `@/modules/issues`; map `ConflictError` / `NotFoundError` to the result union — `delete/actions.ts`
- [ ] Page: `requireAdminPage`; resolve variant by key + language (none → `notFound()`); published → refusal in place; else the question for only-variant or one-of-two, with the thumbnail — `delete/page.tsx`
- [ ] On `ok` redirect to SCR-01 with `done=deleted`; on refusal/gone to SCR-01 with the error notice
- [ ] Strings — `src/app/admin/_lib/strings.ts`
- [ ] Tests — `delete/delete-page.test.tsx`

## Edge cases

| Case | Behaviour |
|---|---|
| «Скасувати» or browser back | nothing changes |
| published meanwhile (publish lock held) | action waits, then `variant_published` refusal |
| action called with no session | `SESSION_ENDED`, nothing deleted |
| page opened for a published variant | refusal only, no delete button |

## Definition of Done

**Task DoD:** Tests show the server action refuses without a session, returns the DeleteVariantResult shapes, and the page renders the only-variant, one-of-two and refused-published states per the manifest.

- [ ] `delete-page.test.tsx` passes
- [ ] `tests/admin-guard.test.ts` passes with the new files
- [ ] layout works at 375 px
- [ ] lint + typecheck clean
