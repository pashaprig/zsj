---
id: T20
title: "Build the upload page (SCR-08) and link it from the list of Issues"
layer: "ui"
deps: ["T9", "T16"]
blocks: ["T21"]
acs: ["AC-10", "AC-12", "AC-15", "AC-16", "AC-17"]
files_hint: ["src/app/admin/issues/[key]/[lang]/articles/page.tsx", "src/app/admin/issues/[key]/[lang]/articles/upload-form.tsx", "src/app/admin/issues/_components/variant-cell.tsx", "src/app/admin/_lib/strings.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T20 — Build the upload page (SCR-08) and link it from the list of Issues

## Place in the sequence

- **Blocked by:** T9 — Write a variant's article set in the publish transaction and read published articles, tags and counts, T16 — Receive the Word file in the guarded upload route handler · **Blocks:** T21 — Build the preview page (SCR-09) with PreviewRow and its join / exclude actions · **Wave:** 7.
- **Lane:** shares files with T21 (`src/app/admin/issues/[key]/[lang]/articles/page.tsx`), T22 (`src/app/admin/_lib/strings.ts`), T23 (`src/app/admin/_lib/strings.ts`) — serialized with them, not parallel.

## Why (user story)

> **As an** Admin
> **I want** to upload the Word file of one Language variant and see the articles the site found in it before anything is published
> **So that** I can correct a wrong split instead of publishing broken articles
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

This task is where the Admin starts — picks the Word file of one Language variant and sees that it is being read.

## Inlined context

> Address: `/admin/issues/<key>/<lang>/articles`, e.g. `/admin/issues/2026-11/ru/articles`, when this Admin session holds **no** preview of the variant (with a preview the same address renders SCR-09; `?new=1` from SCR-09's «Завантажити інший файл» forces this form). `requireAdminPage` first. The page looks the variant up by key and language through `issues` (AC-17). A client form on `AdminForm` sends the file with `fetch` to `POST /admin/api/variants/{variantId}/articles` (`uploadVariantFile`) — addressed by the variant id the page resolved.
>
> | State | Trigger / condition |
> |---|---|
> | default | «← Номери»; h1 «№11, 2026 — російська версія: статті»; «Файл Word» `Label` + `Input type="file" accept=".docx"`; hint «.docx, до 10 МБ»; «Завантажити» and «Скасувати» |
> | default — replace | Variant Published: a `destructive` `Alert` «Публікація замінить 78 опублікованих статей цієї версії. До публікації читачі бачать їх як зараз.» (count from `ArticleCounts`) |
> | pending | «Читаю файл…», disabled with the field; «Це може тривати до 30 секунд.» (`role="status"`) |
> | validation — file refused | 400 `details.file.reason` (or the browser's > 10 MB pre-check): `destructive` `Alert` at the top, focus there: `file_required` «Оберіть файл»; `file_too_large` «Файл більший за 10 МБ»; `legacy_format` «Це файл .doc (.rtf, .odt) — відкрийте його у Word і збережіть як .docx»; `not_docx` «Це не документ Word у форматі .docx»; `unreadable` «Файл не вдається прочитати — можливо, він пошкоджений»; `no_titles` «У файлі не знайдено заголовків статей»; `malformed` → as error. Field emptied |
> | error — no variant | No variant, or 404: `destructive` `Alert` «Спершу створіть номер і його версію з обкладинкою.» with «До номерів»; **no file field** |
> | error | 500 or network: «Не вдалося прочитати файл. Спробуйте ще раз.» |
> | session ended | 401: `AdminForm` goes to SCR-12 (expired) |
> | success | 200 → the same address renders SCR-09 (built by T21) |
>
> — `screens.md` SCR-08, intro + states, abridged · full text: [screens.md](../screens.md)

> | default — cell «no articles yet» | «Завантажити статті» is a live link to `/admin/issues/<key>/<lang>/articles` (SCR-08, or SCR-09 when this session holds a preview) instead of the step-3 placeholder (`articlesLater`) |
> | default — cell «published» | «Опубліковано, 78 статей» from the real `ArticleCounts`; «Замінити статті» → the same address |
>
> — `screens.md` SCR-07 changes, abridged

> **Hard rule:** the Admin area is Ukrainian-only and outside next-intl — its strings live in `src/app/admin/_lib/strings.ts`; Admin screens use `next/link`. Every Admin page calls `requireAdminPage` first.
>
> — `CLAUDE.md` §i18n + `sad.md §8` Authorization, abridged

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Calls `POST /admin/api/variants/{variantId}/articles` (T16): `200 PreviewCreated`, `400` `details.file.reason` ∈ `file_required | file_too_large | legacy_format | not_docx | unreadable | no_titles` (+ `format`), `401`, `404`, `500`.

— `contracts/openapi.yaml`, `uploadVariantFile`, abridged · full text: [openapi.yaml](../contracts/openapi.yaml)

## Acceptance criteria

### AC-10 — happy path

> **Given** the Admin is signed in and Issue №11 exists with its Russian Language variant and cover
> **When** the Admin uploads the Russian variant's Word file
> **Then** the Admin sees a preview of the articles the site found — for each its title, the beginning of its text and its length — in the order of the paper, and nothing is visible to Readers yet. The preview, with its corrections and tags, lasts only for the Admin's current Admin session — it is lost on sign-out or when the session ends; a variant has at most one preview, and uploading another file for it replaces the current preview
>
> — `spec.md §5, AC-10, verbatim` · full text: [spec.md](../spec.md)

### AC-12 — error

> **Given** the Admin is signed in
> **When** the Admin uploads a file that is not a Word document in the .docx format (an older .doc, .rtf or .odt file is rejected with a request to re-save it as .docx), cannot be read, is larger than 10 MB, or in which the site finds no article titles
> **Then** the site rejects it, tells the Admin which of these is the reason, and nothing changes in the variant
>
> — `spec.md §5, AC-12, verbatim` · full text: [spec.md](../spec.md)

### AC-15 — domain invariant (one set of articles per variant)

> **Given** the Russian variant of Issue №11 already has 78 published articles
> **When** the Admin uploads a new Word file for the same variant
> **Then** the site warns that publishing will replace those 78 articles, and replaces them only after the Admin confirms at publishing; in the preview each new article is matched to its earlier version (by title and place in the paper) and the Admin can correct the match; a matched article keeps its tags and its search-engine title and description (AC-19) but takes its title and text from the new file, and the preview marks every matched article whose text differs from the published one so the Admin can re-check it (for example that personal details removed earlier have not come back, AC-11); if its title — and so its address — changed, its old address forever leads Readers to the new one; old articles with no match are removed (AC-07); no article of the old upload stays in search
>
> — `spec.md §5, AC-15, verbatim` · full text: [spec.md](../spec.md)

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

- [ ] `articles/page.tsx` — `requireAdminPage(path)`; variant by key + lang (reuse `find-variant.ts`); no variant → no-variant state; this session's preview and no `?new=1` → render SCR-09 (stub until T21); else the form, with the replace `Alert` when published.
- [ ] `articles/upload-form.tsx` — client component on `AdminForm`; size pre-check; reason → message map; 200 → `router.refresh()`.
- [ ] `src/app/admin/issues/_components/variant-cell.tsx` — the two links; the count from `listIssues` (real `ArticleCounts`, T9).
- [ ] `src/app/admin/_lib/strings.ts` — an `articles` group for SCR-08.
- [ ] Component tests (pattern: `src/app/admin/issues/[key]/[lang]/single-cover-forms.test.tsx`); owner checks at 375 px.

## Edge cases

| Case | Behaviour |
|---|---|
| `/admin/issues/2026-12/uk/articles` with no uk variant | No-variant state, no file field |
| File of 12 MB chosen | Refused in the browser, nothing sent |
| 401 from the route | SCR-12 with the return to this page |
| Upload succeeds | Same address shows the preview |

## Definition of Done

- [ ] Component tests cover every SCR-08 state, the SCR-07 changes and every Edge case row
- [ ] `tests/admin-guard.test.ts` passes with the new page
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green; owner's 375 px check done
