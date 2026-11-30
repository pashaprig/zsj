---
id: T15
title: "Extend AdminForm to send to upload routes with fetch and build the CoverPicker that keeps a chosen picture across refusals"
layer: "ui"
deps: []
blocks: ["T17", "T18"]
acs: ["AC-02", "AC-03", "AC-13"]
files_hint: ["src/app/admin/_components/admin-form.tsx", "src/app/admin/_components/admin-form.test.tsx", "src/app/admin/issues/_components/cover-picker.tsx", "src/app/admin/issues/_components/cover-picker.test.tsx", "src/app/admin/_lib/strings.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"     # measured: 58 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T15 — Extend AdminForm to send to upload routes with fetch and build the CoverPicker that keeps a chosen picture across refusals

## Place in the sequence

- **Blocked by:** — · **Blocks:** T17 — Build the Create Issue form (SCR-02) on AdminForm with two CoverPicker…, T18 — Build the Add variant form (SCR-03) and the Replace Cover form (SCR-04… · **Wave:** 1 — no prerequisites, starts at once.
- **Lane:** shares `src/app/admin/_lib/strings.ts` with T16; shares `src/app/admin/_lib/strings.ts` with T17; shares `src/app/admin/_lib/strings.ts` with T18; shares `src/app/admin/_lib/strings.ts` with T19 — serialized.

## Why (user story)

> **As an** Admin
> **I want** to enter an Issue's year and its number within the year and add one or both of its Language variants, each with its Cover
> **So that** I can then upload the articles of those variants
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task gives every upload form its shared behaviour: pictures stay in the page, refusals explain themselves, an ended session costs only the pictures.

## Inlined context

> The create, add-variant and replace-Cover forms are client components built on `AdminForm`: they hold the chosen pictures in the page (React state), check type, size and pixel size in the browser for quick feedback (the server stays the judge), and send with `fetch` to the upload routes, so a refusal never empties a chosen picture (AC-02, AC-03) — a plain form send cannot keep file fields, and the server may keep nothing before the Issue exists (ux-flows design input). `AdminForm` learns to treat an upload route's refusal (401) as `session_ended`; after signing in the fields come back and the pictures are chosen again (AC-13).
>
> — `sad.md §4, UI architecture (web-frontend), abridged` · full text: [sad.md](../sad.md)

> | `AdminForm` (`src/app/admin/_components/admin-form.tsx`) | It learns to send to an upload route with `fetch` and treat a 401 as `session_ended` (sad.md §4, §5); it maps a 400 `details` onto fields and pictures, and keeps the pictures of a `CoverPicker` across every refusal except `session_ended`. Its draft still never holds a file | SCR-02, SCR-03, SCR-04 (fetch); SCR-05 (server action, unchanged) |
>
> — `screens.md §New components, Changed components, AdminForm row, verbatim` · full text: [screens.md](../screens.md)

> | `CoverPicker` (`src/app/admin/issues/_components/`, client) | A file field that keeps the chosen picture in React state across refusals (sad.md §4), shows a preview with size and pixel size, pre-checks type by content, 10 MB and 600–6 000 px in the browser, and shows a reason per picture (AC-02, AC-03). `Input type="file"` alone cannot keep a file across a re-render, preview it or explain a rejection. Used on SCR-02 (×2), SCR-03, SCR-04 | pending |
>
> — `screens.md §New components, CoverPicker row, verbatim` · full text: [screens.md](../screens.md)

> | picture chosen | A picture is chosen in a `CoverPicker`: a preview, the file's size and pixel size, «Змінити» / «Прибрати». The browser checks type by content (magic bytes), size and pixel size at once and shows a reason before sending; the server stays the judge (sad.md §4). AC-03 |
> | validation — picture | … The rejected picture's `CoverPicker` shows the reason and is emptied for a new choice: «Не JPEG, PNG чи WebP», «Файл не читається», «Більше 10 МБ», «Довша сторона менше 600 px», «Довша сторона більше 6 000 px», «Оберіть обкладинку» (`cover_required`). The other picture and the fields stay. |
>
> — `screens.md SCR-02, states «picture chosen» + «validation — picture», abridged` · full text: [screens.md](../screens.md)

> | Session-expired forms | `AdminForm` keeps the typed fields in the tab's `sessionStorage` and refills them after sign-in; chosen pictures stay in the page across a refusal but are chosen again after signing in (AC-13); a route's 401 counts as `session_ended` | admin-login §4 choice 3 |
>
> — `sad.md §8, Session-expired forms row, verbatim` · full text: [sad.md](../sad.md)

> - `src/components/ui/`: `Button` (variants `default` / `secondary` / `outline` / `ghost` / `link`, sizes `sm` / `default` / `lg`, `asChild`), `Input`, `Label`, `Alert` (variants `default` / `destructive`).
> - `src/app/admin/_components/`: `AdminSessionBar`, `AdminForm` (session-aware form wrapper; extended by this feature — §New components, «Changed components»).
> - `formatIssueLabel` / `formatIssueKey` from `@/modules/issues` for «№7–8, 2026» and «2026-07-08».
> - Not usable here: `IssueTile`, `YearSwitcher`, `SiteHeader`, `LanguageSwitcher` — they depend on next-intl and `@/i18n/navigation`, and the Admin area is Ukrainian-only and outside next-intl (project ADR-0006). Admin links use `next/link`.
>
> — `screens.md §Source, Component inventory used, verbatim` · full text: [screens.md](../screens.md)

> **Strings:** every Admin string lives in `src/app/admin/_lib/strings.ts`, Ukrainian only (CLAUDE.md i18n exception). The wording below is indicative; the meaning is the contract. The existing `form.restored` and `form.chooseFileAgain` strings are reused as they are.
>
> — `screens.md §Source, Strings, verbatim` · full text: [screens.md](../screens.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

- Consumes (does not author): any upload route's `401` → `session_ended`; `400 validation_error` `details.fields[] { field, rule }`, `details.covers[] { language?, reason }`, `details.body = body_too_large`.

— `contracts/openapi.yaml, components.responses SessionEnded / IssueInvalid / CoverInvalid, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

## Acceptance criteria

### AC-02 (US-01) — error (identity fields)

> **Given** the Admin is creating an Issue
> **When** the year is missing or outside 2002 (the paper's first year) to the next calendar year, the number is missing or is neither a whole number from 1 to 24 nor a double issue of two consecutive numbers within 1 to 24 (e.g. «7–8»), or no Language variant is chosen
> **Then** nothing is created; the site shows the Admin which field is wrong and its rule, and keeps everything the Admin entered, including the Cover pictures already chosen — the Admin does not choose them again, and the site keeps none of them until the Issue is created. Readers see an Issue as its number and year («№11, 2026», «№7–8, 2026»); the site has no month field
>
> — `spec.md §5, AC-02, verbatim` · full text: [spec.md](../spec.md)

### AC-03 (US-01, US-02, US-04) — error (Cover file)

> **Given** the Admin is creating an Issue, adding a Language variant, or replacing a Cover
> **When** the chosen Cover is not a JPEG, PNG or WebP picture (judged by what the file contains, not by its name; a JPEG in print colours, CMYK, is accepted), cannot be read, is larger than 10 MB, or its longer side is shorter than 600 or longer than 6 000 pixels
> **Then** the site rejects it and tells the Admin which of these is the reason; nothing is created or changed, and on a replacement the current Cover stays; the rest of the form, and any other Cover picture that meets AC-03, stays as the Admin entered or chose it
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

### AC-13 (US-01) — error (session expired while sending a Cover)

> **Given** the Admin session expired while the Admin was sending the form to create an Issue with a Cover
> **When** the Admin signs in again
> **Then** nothing was created; the form opens again with the year, number and chosen languages as the Admin entered them, and the Admin chooses the Cover picture again — the site never keeps a file sent without a valid Admin session (refines admin-login AC-09 for files)
>
> — `spec.md §5, AC-13, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `AdminForm`: optional `upload={ url, method }` mode — build `FormData` from fields + pictures supplied by children, `fetch`; 401 → existing `session_ended` path (draft saved, files never in draft); 400 → expose `{ fields, covers }` to children; keep the existing server-action mode unchanged — `admin-form.tsx`
- [ ] `CoverPicker({ name, language?, error, onChange })`: hidden `input[type=file]`, picture kept in state, preview via object URL (revoked), size + pixel size, magic-byte check (JPEG FF D8 FF, PNG 89 50 4E 47, WebP RIFF…WEBP), 10 MB, longer side 600–6 000 via `createImageBitmap` — `cover-picker.tsx`
- [ ] Accessible: reason linked by `aria-describedby`, `aria-invalid` on error
- [ ] Ukrainian strings for the six reasons + «Змінити» / «Прибрати» / «Обрати файл» — `src/app/admin/_lib/strings.ts`
- [ ] Component tests for both — `admin-form.test.tsx`, `cover-picker.test.tsx`

## Edge cases

| Case | Behaviour |
|---|---|
| 401 from the upload route | fields saved to `sessionStorage`, pictures dropped, redirect to sign-in `expired=1` |
| 400 with one bad picture of two | bad picker emptied with its reason; good picker keeps its picture |
| file named `cover.jpg` that is a PDF | pre-check «Не JPEG, PNG чи WebP», nothing sent |
| network failure | pictures and fields kept; error state exposed to the page |

## Definition of Done

**Task DoD:** Component tests show AdminForm maps an upload route's 401 to session_ended keeping typed fields but no file, maps 400 details onto fields and pictures, and CoverPicker keeps its picture across a refusal and shows the browser pre-check reason.

- [ ] `admin-form.test.tsx` (existing + new cases) and `cover-picker.test.tsx` pass
- [ ] sign-in form behaviour unchanged (admin-login tests green)
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
