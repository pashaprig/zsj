---
id: T16
title: "Build the list of Issues (SCR-01) with IssueRow and VariantCell, and the «Номери» link on the Admin start page (SCR-07)"
layer: "ui"
deps: ["T12"]
blocks: ["T20"]
acs: ["AC-05", "AC-07", "AC-12"]
files_hint: ["src/app/admin/issues/page.tsx", "src/app/admin/issues/_components/issue-row.tsx", "src/app/admin/issues/_components/variant-cell.tsx", "src/app/admin/issues/issue-list.test.tsx", "src/app/admin/page.tsx", "src/app/admin/_lib/strings.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"     # measured: 76 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T16 — Build the list of Issues (SCR-01) with IssueRow and VariantCell, and the «Номери» link on the Admin start page (SCR-07)

## Place in the sequence

- **Blocked by:** T12 — Wire the Admin use cases and the publish lock helper into the issues p… · **Blocks:** T20 — Add the feature integration tests: nothing kept without a session, not… · **Wave:** 4 — after its last prerequisite (T12).
- **Lane:** shares `src/app/admin/_lib/strings.ts` with T15; shares `src/app/admin/_lib/strings.ts` with T17; shares `src/app/admin/_lib/strings.ts` with T18; shares `src/app/admin/_lib/strings.ts` with T19 — serialized.

## Why (user story)

> **As an** Admin
> **I want** a list of all Issues, newest first, with each one's Language variants with their Covers, and whether each variant has no articles yet or is published (and with how many articles)
> **So that** I can find the variant I need to work on and see what is still unfinished
>
> — `spec.md §4, US-03, verbatim` · full text: [spec.md](../spec.md)

This task builds the hub every Admin action starts from and returns to.

## Inlined context

> Address: `/admin/issues`, `/admin/issues?year=2019` (an open year), with an optional notice after an action, e.g. `?year=2026&done=created&at=2026-11#2026-11`. `requireAdminPage` first. Server-rendered per request, `no-store`. Data: `listIssues(openYear?)` → `IssueList` (api-sync-report §C).
> | default | … One year heading per year that has an Issue, newest first. The open year … shows its rows, newest number first, a double issue at its higher number. Every other year is a closed heading link `?year=YYYY`, and its Covers are not loaded. Each row: «№11, 2026» and one cell per language, `uk` then `ru` … |
> | cell «no variant» | A neutral «Немає версії», not an error colour, with «+ Додати». |
> | cell «no articles yet» | Cover thumbnail from `/admin/covers/<variant id>/thumb`, «Ще без статей», actions «Завантажити статті» (→ SCR-06), «Замінити обкладинку» (→ SCR-04) and «Видалити» (→ SCR-05). |
> | cell «published» | Thumbnail, «Опубліковано, 78 статей», actions «Замінити статті» (→ SCR-06) and «Замінити обкладинку». **No delete action.** |
> | empty | No Issues at all. h1 «Номери», «Номерів ще немає.» and «+ Створити номер». |
> | success | … A `default`-variant `Alert` at the top names what happened, and the page is anchored at the Issue's row (`#<key>`) … announced (`role="status"`) … |
> | error — refused or gone | A `destructive` `Alert`: … (AC-10, `reason: variant_published`); «Цієї версії вже немає» …; «Цього номера вже немає» … |
> | thumbnail missing | `getAdminCover` answers 404 … the fixed box keeps its size and shows the `alt` text «Обкладинка недоступна» |
> | loading | N/A … Thumbnails have a fixed box (`width` / `height`), and the first row loads eagerly while the rest load lazily |
>
> — `screens.md SCR-01, address + state table, abridged` · full text: [screens.md](../screens.md)

> ### SCR-07 — Admin area start page
> Owned by admin-login (its screens SCR-02). **Change by this feature:** under the h1 a link «Номери» → SCR-01 (`Button` `variant="link"`, `asChild`, `next/link`).
>
> — `screens.md SCR-07, abridged` · full text: [screens.md](../screens.md)

> ```ts
> type IssueList = {
>   years: number[];                    // DISTINCT issue.year, newest first
>   openYear: number | null;            // the address's year if it has Issues, else the newest; null when there are none
>   issues: Array<{                     // the open year only, ordered by number_high DESC
>     key: string; label: string;       // «2026-07-08», «№7–8, 2026»
>     variants: Record<'uk' | 'ru',
>       | { state: 'none' }
>       | { state: 'no_articles'; variantId: string; coverVersion: string }
>       | { state: 'published'; variantId: string; coverVersion: string; articleCount: number }>;
>   }>;
> };
> ```
>
> — `contracts/api-sync-report.md §C, IssueList, verbatim` · full text: [api-sync-report.md](../contracts/api-sync-report.md)

> - `src/components/ui/`: `Button` (variants `default` / `secondary` / `outline` / `ghost` / `link`, sizes `sm` / `default` / `lg`, `asChild`), `Input`, `Label`, `Alert` (variants `default` / `destructive`).
> - `src/app/admin/_components/`: `AdminSessionBar`, `AdminForm` (session-aware form wrapper; extended by this feature — §New components, «Changed components»).
> - `formatIssueLabel` / `formatIssueKey` from `@/modules/issues` for «№7–8, 2026» and «2026-07-08».
> - Not usable here: `IssueTile`, `YearSwitcher`, `SiteHeader`, `LanguageSwitcher` — they depend on next-intl and `@/i18n/navigation`, and the Admin area is Ukrainian-only and outside next-intl (project ADR-0006). Admin links use `next/link`.
>
> — `screens.md §Source, Component inventory used, verbatim` · full text: [screens.md](../screens.md)

> **File:** inline wireframes below, **mobile-first at 375 px** (ux-flows Platform decisions; the owner's posture for every layout, the Admin area included). The Admin shell (`src/app/admin/layout.tsx`, `max-w-5xl`) stays; wider layouts are noted per screen.
>
> — `screens.md §Source, File, verbatim` · full text: [screens.md](../screens.md)

> admin-login contract ([its sad.md §5](../admin-login/sad.md)): every Admin page calls `requireAdminPage` first, every Admin action and route handler calls `requireAdminAction` first (a route refuses with `refuseRoute()`); every Admin form that writes is built on `AdminForm`; `tests/admin-guard.test.ts` fails CI when a file under `src/app/admin/` skips the guard.
>
> — `sad.md §2, Technical constraints, admin-login contract, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

- Reads `listIssues(openYear?)` from `@/modules/issues` (no HTTP); thumbnails point at `GET /admin/covers/{variantId}/thumb` (T14).

— `contracts/api-sync-report.md §C, List of Issues, abridged` · full text: [api-sync-report.md](../contracts/api-sync-report.md)

## Acceptance criteria

### AC-05 (US-02) — happy path (add the other variant; single-language Issues)

> **Given** Issue №11 of 2026 has only its Russian Language variant
> **When** the Admin adds its Ukrainian variant with a Cover that meets AC-03
> **Then** the list shows Issue №11 of 2026 with both variants; the Russian variant's state does not change, and the Ukrainian one is in the state «no articles yet», ready for its articles. An Issue with a single variant is a complete Issue — for example any issue before 2022, when the paper came out in Russian only: its variant is published and shown to Readers without waiting for the other language, the list shows the missing language neutrally as «no variant» (not as an error or unfinished work), and the public site never tells a Reader whether an Issue has, or lacks, a variant in the other language. The site does not restrict which languages an Issue of any year may have
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

### AC-07 (US-03) — happy path (list of Issues)

> **Given** the Admin is signed in and several Issues exist
> **When** the Admin opens the list of Issues
> **Then** the Issues are grouped by year, newest year first, with the newest year open and every other year closed until the Admin opens it (Covers of a closed year are not loaded); within a year they are ordered by number, newest first; a double issue sorts by its higher number (№7–8 sits where №8 would); each row shows «№11, 2026» and, for each language, one of: «no variant» with an action to add it; the Cover thumbnail with «no articles yet» and actions to upload articles, replace the Cover or delete the variant; or the Cover thumbnail with «published, 78 articles» and actions to replace the articles (article-search AC-15) or replace the Cover — never to delete it. An open preview of a variant's articles (article-search AC-10) does not change the variant's state in the list
>
> — `spec.md §5, AC-07, verbatim` · full text: [spec.md](../spec.md)

### AC-12 (US-01, US-02, US-03, US-04, US-05) — authorization

> **Given** a Visitor without an Admin session
> **When** they try to create an Issue, add a Language variant, replace a Cover, delete a variant or an Issue, or see the list of Issues
> **Then** the site refuses as for any Admin area action (admin-login AC-05): nothing changes, no Admin data is shown, and a picture they sent is not kept anywhere
>
> — `spec.md §5, AC-12, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Page: `requireAdminPage('/admin/issues…')` first; parse `year`, `done`, `at`; render headings, open year rows, notice `Alert` — `src/app/admin/issues/page.tsx`
- [ ] `IssueRow` (`id={key}` anchor) and `VariantCell` (three states, thumbnail fixed box, `alt` fallback, eager first row) — `_components/issue-row.tsx`, `_components/variant-cell.tsx`
- [ ] Links: add `/admin/issues/<key>/<lang>/add`, `/cover`, `/delete`; upload articles → article-search's address (placeholder link until it exists)
- [ ] «Номери» link on the start page — `src/app/admin/page.tsx`
- [ ] Strings — `src/app/admin/_lib/strings.ts`
- [ ] Render tests per state — `issue-list.test.tsx`

## Edge cases

| Case | Behaviour |
|---|---|
| published cell | no «Видалити» link rendered |
| Issue with only `ru` | uk cell «Немає версії» in neutral colour, row looks complete |
| closed year | heading link only, zero `<img>` for it |
| `?done=deleted&at=2026-12` (Issue gone) | success notice, no anchor target — page still renders |
| no session | redirect to sign-in with `next`, nothing rendered |

## Definition of Done

**Task DoD:** Render tests show SCR-01 in its default, empty, success, error, thumbnail-missing and redirect states per the manifest, with no delete action on a published cell and closed years rendered as links without Covers.

- [ ] `issue-list.test.tsx` covers every SCR-01 state above
- [ ] `tests/admin-guard.test.ts` passes
- [ ] layout works at 375 px (no horizontal scroll)
- [ ] lint + typecheck clean
