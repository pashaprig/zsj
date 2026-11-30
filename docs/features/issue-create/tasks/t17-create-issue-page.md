---
id: T17
title: "Build the Create Issue form (SCR-02) on AdminForm with two CoverPickers sending to POST /admin/api/issues"
layer: "ui"
deps: ["T13", "T15"]
blocks: []
acs: ["AC-01", "AC-02", "AC-03", "AC-04", "AC-13"]
files_hint: ["src/app/admin/issues/new/page.tsx", "src/app/admin/issues/new/create-issue-form.tsx", "src/app/admin/issues/new/create-issue-form.test.tsx", "src/app/admin/_lib/strings.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"     # measured: 64 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T17 — Build the Create Issue form (SCR-02) on AdminForm with two CoverPickers sending to POST /admin/api/issues

## Place in the sequence

- **Blocked by:** T13 — Add the three upload route handlers that check the Admin session befor…, T15 — Extend AdminForm to send to upload routes with fetch and build the Cov… · **Blocks:** — · **Wave:** 5 — after its last prerequisite (T13, T15).
- **Lane:** shares `src/app/admin/_lib/strings.ts` with T15; shares `src/app/admin/_lib/strings.ts` with T16; shares `src/app/admin/_lib/strings.ts` with T18; shares `src/app/admin/_lib/strings.ts` with T19 — serialized.

## Why (user story)

> **As an** Admin
> **I want** to enter an Issue's year and its number within the year and add one or both of its Language variants, each with its Cover
> **So that** I can then upload the articles of those variants
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task is the form the Admin uses to register an Issue in a couple of minutes.

## Inlined context

> Address: `/admin/issues/new`. `requireAdminPage` first. A client form on `AdminForm`, sent with `fetch` to `POST /admin/api/issues` (multipart). The chosen pictures live in the page (React state), not in the form's draft.
> | default | h1 «Новий номер». «Рік» (`Input`, numeric, prefilled with the current year), «Номер» (`Input`, text, hint «11 або 7–8 для подвійного»), «Мовні версії»: two checkboxes «Українська» and «Російська», none ticked. Ticking one shows its `CoverPicker`. «Створити» and «Скасувати» (→ SCR-01). |
> | pending | After «Створити»: the button shows «Створення…» and is disabled with every field, so a double click sends once (AC-04). |
> | validation — fields | `createIssue` 400 `details.fields`. Each wrong field gets its message under it, linked by `aria-describedby`, and a `destructive` `Alert` at the top lists them … Everything entered and every chosen picture stays. |
> | conflict | `createIssue` 409 `issue_exists`. A `destructive` `Alert`: «Номер №7–8, 2026 вже існує» (the `holder_key`) with «Відкрити його» → SCR-01 `?year=2026#2026-07-08`. Nothing is created; the form stays as entered, but its pictures are used nowhere … |
> | error | `createIssue` 500, `details.body = body_too_large` (400), or the request fails on the network: … «Не вдалося зберегти. Спробуйте ще раз.» (for a too-large body: «Файли завеликі»). The form and the pictures stay. |
> | session ended | `createIssue` 401: `AdminForm` keeps year, number and the ticked languages in `sessionStorage`, drops the pictures and goes to SCR-08 (expired). After signing in the same form is refilled once … and the ticked languages' `CoverPicker`s are empty. |
> | success | `createIssue` 201 → SCR-01 `success` anchored at the new Issue |
>
> — `screens.md SCR-02, address + state table, abridged` · full text: [screens.md](../screens.md)

> - `src/components/ui/`: `Button` (variants `default` / `secondary` / `outline` / `ghost` / `link`, sizes `sm` / `default` / `lg`, `asChild`), `Input`, `Label`, `Alert` (variants `default` / `destructive`).
> - `src/app/admin/_components/`: `AdminSessionBar`, `AdminForm` (session-aware form wrapper; extended by this feature — §New components, «Changed components»).
> - `formatIssueLabel` / `formatIssueKey` from `@/modules/issues` for «№7–8, 2026» and «2026-07-08».
> - Not usable here: `IssueTile`, `YearSwitcher`, `SiteHeader`, `LanguageSwitcher` — they depend on next-intl and `@/i18n/navigation`, and the Admin area is Ukrainian-only and outside next-intl (project ADR-0006). Admin links use `next/link`.
>
> — `screens.md §Source, Component inventory used, verbatim` · full text: [screens.md](../screens.md)

> **File:** inline wireframes below, **mobile-first at 375 px** (ux-flows Platform decisions; the owner's posture for every layout, the Admin area included). The Admin shell (`src/app/admin/layout.tsx`, `max-w-5xl`) stays; wider layouts are noted per screen.
>
> — `screens.md §Source, File, verbatim` · full text: [screens.md](../screens.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

- `POST /admin/api/issues` multipart `year`, `number`, `languages` (repeated), `cover_uk`, `cover_ru` → `201 { issue: { key, … } }` · `400 details.fields / details.covers / details.body` · `401` · `409 { reason: issue_exists, holder_key }` · `500`.

— `contracts/openapi.yaml, operationId createIssue, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

## Acceptance criteria

### AC-01 (US-01) — happy path

> **Given** the Admin is signed in and no Issue №11 of 2026 exists
> **When** the Admin creates Issue №11 of 2026 with its Russian Language variant and a Cover that meets AC-03
> **Then** the Admin sees Issue №11 of 2026 in the list of Issues with its Russian variant, its Cover and the state «no articles yet», and can go straight from there to uploading that variant's articles (article-search AC-10); Readers see nothing of it (AC-11)
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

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

### AC-04 (US-01) — domain invariant (one Issue per year and number)

> **Given** Issue №11 of 2026 already exists
> **When** the Admin creates Issue №11 of 2026 again — including by sending the same form twice in a row or resending it after a slow response
> **Then** exactly one Issue №11 of 2026 exists; the site tells the Admin that this Issue already exists and offers to open it, to add its missing variant or replace a Cover there; the Cover picture chosen in the rejected form is applied nowhere — the Admin chooses it again in the existing Issue. A double issue takes both its numbers: while №7–8 of 2026 exists, neither №7 nor №8 of 2026 can be created, and the other way round — the site names the existing Issue that already holds the number
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

### AC-13 (US-01) — error (session expired while sending a Cover)

> **Given** the Admin session expired while the Admin was sending the form to create an Issue with a Cover
> **When** the Admin signs in again
> **Then** nothing was created; the form opens again with the year, number and chosen languages as the Admin entered them, and the Admin chooses the Cover picture again — the site never keeps a file sent without a valid Admin session (refines admin-login AC-09 for files)
>
> — `spec.md §5, AC-13, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Server page: `requireAdminPage('/admin/issues/new')`, default year from the clock — `new/page.tsx`
- [ ] Client form on `AdminForm` upload mode: inputs, fieldset with two checkboxes, a `CoverPicker` per ticked language, top `Alert` for fields/conflict/error — `new/create-issue-form.tsx`
- [ ] On 201 navigate to `/admin/issues?year=<y>&done=created&at=<key>#<key>`
- [ ] Strings — `src/app/admin/_lib/strings.ts`
- [ ] Component tests with a mocked `fetch` per state — `new/create-issue-form.test.tsx`

## Edge cases

| Case | Behaviour |
|---|---|
| double click on «Створити» | one request (button + fields disabled while pending) |
| 409 `issue_exists` | Alert names the holder, link to it; pictures not reused anywhere |
| unticking a language after choosing its picture | picture discarded, not sent |
| 401 then sign-in | year, number, languages refilled; pickers empty with «оберіть знову» |

## Definition of Done

**Task DoD:** Component tests show SCR-02 in its default, picture chosen, pending, validation fields, validation picture, conflict, error, session ended and success states per the manifest.

- [ ] `create-issue-form.test.tsx` covers every SCR-02 state
- [ ] layout works at 375 px
- [ ] lint + typecheck clean
