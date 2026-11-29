---
id: T14
title: "Add the guarded, never-cached Admin Cover route for list thumbnails of any variant"
layer: "ports"
deps: ["T12"]
blocks: ["T20"]
acs: ["AC-07", "AC-11", "AC-12"]
files_hint: ["src/app/admin/covers/[variant]/[size]/route.ts", "src/app/admin/covers/admin-cover-route.int.test.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"     # measured: 42 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T14 — Add the guarded, never-cached Admin Cover route for list thumbnails of any variant

## Place in the sequence

- **Blocked by:** T12 — Wire the Admin use cases and the publish lock helper into the issues p… · **Blocks:** T20 — Add the feature integration tests: nothing kept without a session, not… · **Wave:** 4 — after its last prerequisite (T12).
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** a list of all Issues, newest first, with each one's Language variants with their Covers, and whether each variant has no articles yet or is published (and with how many articles)
> **So that** I can find the variant I need to work on and see what is still unfinished
>
> — `spec.md §4, US-03, verbatim` · full text: [spec.md](../spec.md)

This task lets the Admin see unpublished Covers in the list without ever exposing them on a public address.

## Inlined context

> US-03, AC-07, AC-11, AC-12; sad.md §6 flow 5 and Cross-cutting. Used for the list's thumbnails. Never cached (`Cache-Control: no-store`), never reachable without an Admin session; Readers use the public route `/covers/<lang>/<issue key>/<size>` of cover-archive, which serves Published variants only.
>
> — `contracts/openapi.yaml, getAdminCover description, verbatim` · full text: [openapi.yaml](../contracts/openapi.yaml)

> | Visibility | Unchanged: only Published variants reach public pages and the public Cover route (`publishedIn`); the Admin sees unpublished Covers only through the guarded Admin Cover route | cover-archive ADR-0002 |
>
> — `sad.md §8, Visibility row, verbatim` · full text: [sad.md](../sad.md)

> admin-login contract ([its sad.md §5](../admin-login/sad.md)): every Admin page calls `requireAdminPage` first, every Admin action and route handler calls `requireAdminAction` first (a route refuses with `refuseRoute()`); every Admin form that writes is built on `AdminForm`; `tests/admin-guard.test.ts` fails CI when a file under `src/app/admin/` skips the guard.
>
> — `sad.md §2, Technical constraints, admin-login contract, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

- `GET /admin/covers/{variantId}/{size}` (`getAdminCover`), `size` ∈ `full` | `thumb` → `200 image/webp` + `Cache-Control: no-store` · `401 SessionEnded` · `404 { error: { code: not_found, message: Cover not found } }` (no such variant, id or size does not parse, or file missing).

— `contracts/openapi.yaml, operationId getAdminCover, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

## Acceptance criteria

### AC-07 (US-03) — happy path (list of Issues)

> **Given** the Admin is signed in and several Issues exist
> **When** the Admin opens the list of Issues
> **Then** the Issues are grouped by year, newest year first, with the newest year open and every other year closed until the Admin opens it (Covers of a closed year are not loaded); within a year they are ordered by number, newest first; a double issue sorts by its higher number (№7–8 sits where №8 would); each row shows «№11, 2026» and, for each language, one of: «no variant» with an action to add it; the Cover thumbnail with «no articles yet» and actions to upload articles, replace the Cover or delete the variant; or the Cover thumbnail with «published, 78 articles» and actions to replace the articles (article-search AC-15) or replace the Cover — never to delete it. An open preview of a variant's articles (article-search AC-10) does not change the variant's state in the list
>
> — `spec.md §5, AC-07, verbatim` · full text: [spec.md](../spec.md)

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

- [ ] `GET`: `requireAdminAction()` first → `refuseRoute()`; parse size; `readAdminCover(variantId, size)` from `@/modules/issues` → bytes or 404 — `src/app/admin/covers/[variant]/[size]/route.ts`
- [ ] Headers `Content-Type: image/webp`, `Cache-Control: no-store`
- [ ] Route tests — `admin-cover-route.int.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| unpublished variant, Admin signed in | 200 — the Admin sees it |
| same address, no session | 401, no bytes |
| file lost on disk | 404 (the list shows «Обкладинка недоступна») |
| `size=original` | 404 |

## Definition of Done

**Task DoD:** Route tests show the Admin Cover route answers 401 without a session, 404 for an unknown variant, bad size or missing file, and 200 image/webp with Cache-Control no-store for a signed-in Admin, also for an unpublished variant.

- [ ] `admin-cover-route.int.test.ts` passes
- [ ] `tests/admin-guard.test.ts` passes with the new file
- [ ] lint + typecheck clean
