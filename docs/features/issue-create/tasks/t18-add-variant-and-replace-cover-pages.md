---
id: T18
title: "Build the Add variant form (SCR-03) and the Replace Cover form (SCR-04)"
layer: "ui"
deps: ["T13", "T15"]
blocks: []
acs: ["AC-03", "AC-05", "AC-06", "AC-08", "AC-13"]
files_hint: ["src/app/admin/issues/[key]/[lang]/add/page.tsx", "src/app/admin/issues/[key]/[lang]/add/add-variant-form.tsx", "src/app/admin/issues/[key]/[lang]/cover/page.tsx", "src/app/admin/issues/[key]/[lang]/cover/replace-cover-form.tsx", "src/app/admin/issues/[key]/[lang]/single-cover-forms.test.tsx", "src/app/admin/_lib/strings.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"     # measured: 68 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T18 — Build the Add variant form (SCR-03) and the Replace Cover form (SCR-04)

## Place in the sequence

- **Blocked by:** T13 — Add the three upload route handlers that check the Admin session befor…, T15 — Extend AdminForm to send to upload routes with fetch and build the Cov… · **Blocks:** — · **Wave:** 5 — after its last prerequisite (T13, T15).
- **Lane:** shares `src/app/admin/_lib/strings.ts` with T15; shares `src/app/admin/_lib/strings.ts` with T16; shares `src/app/admin/_lib/strings.ts` with T17; shares `src/app/admin/_lib/strings.ts` with T19 — serialized.

## Why (user story)

> **As an** Admin
> **I want** to add a Language variant with its Cover to an Issue that already has the other one
> **So that** I can start with the language whose files are ready and not wait for the second
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

This task gives the Admin the two one-picture forms: the missing language later, and a better Cover at any time.

## Inlined context

> SCR-03 Address: `/admin/issues/<key>/<lang>/add` … sent to `POST /admin/api/issues/{key}/variants/{language}`.
> | default | The Issue exists and has no variant in this language. h1 «№11, 2026 — українська версія», one `CoverPicker`, «Додати» and «Скасувати» (→ SCR-01 at the Issue). |
> | conflict | `addVariant` 409 `language_taken` …, **or** the page is opened when the language already has a variant. A `destructive` `Alert` «У номера може бути лише одна українська версія» with «Замінити її обкладинку» → SCR-04 for that variant. No `CoverPicker` when opened in this state. |
> | error — Issue gone | `addVariant` 404 → SCR-01 `error` «Цього номера вже немає». Opening the page for a key that does not parse or an Issue that does not exist → the Admin «page not found» |
> | success | 201 → SCR-01 `success` at the Issue, both cells shown, the other one unchanged. |
> SCR-04 Address: `/admin/issues/<key>/<lang>/cover`. … The page resolves the variant id on the server and the client form sends to `PUT /admin/api/variants/{variantId}/cover`, so a stale tab never touches a recreated variant.
> | default | … «Зараз:» with the current Cover (`/admin/covers/<id>/thumb`) and its state …, «Нова обкладинка» `CoverPicker`, «Замінити» and «Скасувати». For a published variant a note: «Читачі побачать нову обкладинку протягом хвилини». |
> | validation — picture | … «Зараз:» still shows the current Cover — it stays. |
> | error — variant gone | `replaceCover` 404 → SCR-01 `error` «Цієї версії вже немає». Opening the page for a missing variant → Admin «page not found». |
> | success | 200 → SCR-01 `success` «Обкладинку замінено» … |
> Both: pending («Додавання…» / «Заміна…», disabled); error (500 or network: «Не вдалося зберегти…», the picture stays); session ended (401 → SCR-08 → same form refilled, `form.restored` + `form.chooseFileAgain`).
>
> — `screens.md SCR-03 + SCR-04, state tables, abridged` · full text: [screens.md](../screens.md)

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

- `POST /admin/api/issues/{key}/variants/{language}` multipart `cover` → `201` · `400` · `401` · `404` · `409 { reason: language_taken, variant_id }`.
- `PUT /admin/api/variants/{variantId}/cover` multipart `cover` → `200` · `400` · `401` · `404`.

— `contracts/openapi.yaml, operationIds addVariant + replaceCover, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

## Acceptance criteria

### AC-03 (US-01, US-02, US-04) — error (Cover file)

> **Given** the Admin is creating an Issue, adding a Language variant, or replacing a Cover
> **When** the chosen Cover is not a JPEG, PNG or WebP picture (judged by what the file contains, not by its name; a JPEG in print colours, CMYK, is accepted), cannot be read, is larger than 10 MB, or its longer side is shorter than 600 or longer than 6 000 pixels
> **Then** the site rejects it and tells the Admin which of these is the reason; nothing is created or changed, and on a replacement the current Cover stays; the rest of the form, and any other Cover picture that meets AC-03, stays as the Admin entered or chose it
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

### AC-05 (US-02) — happy path (add the other variant; single-language Issues)

> **Given** Issue №11 of 2026 has only its Russian Language variant
> **When** the Admin adds its Ukrainian variant with a Cover that meets AC-03
> **Then** the list shows Issue №11 of 2026 with both variants; the Russian variant's state does not change, and the Ukrainian one is in the state «no articles yet», ready for its articles. An Issue with a single variant is a complete Issue — for example any issue before 2022, when the paper came out in Russian only: its variant is published and shown to Readers without waiting for the other language, the list shows the missing language neutrally as «no variant» (not as an error or unfinished work), and the public site never tells a Reader whether an Issue has, or lacks, a variant in the other language. The site does not restrict which languages an Issue of any year may have
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

### AC-06 (US-02) — domain invariant (one variant per language)

> **Given** Issue №11 of 2026 already has a Russian Language variant
> **When** the Admin tries to add another Russian variant to it
> **Then** the site blocks it, explains that an Issue has only one variant per language, and offers to replace that variant's Cover instead
>
> — `spec.md §5, AC-06, verbatim` · full text: [spec.md](../spec.md)

### AC-08 (US-04) — happy path (replace a Cover)

> **Given** the Russian variant of Issue №11 of 2026 is published
> **When** the Admin replaces its Cover with a picture that meets AC-03
> **Then** within one minute Readers see the new Cover everywhere the variant's Cover appears (archive, search results, article pages; link previews on other sites refresh by those sites' own rules); the old Cover is no longer kept, and its old address now leads to the new Cover, so links and previews already shared keep showing a Cover; the variant's articles and their addresses do not change
>
> — `spec.md §5, AC-08, verbatim` · full text: [spec.md](../spec.md)

### AC-13 (US-01) — error (session expired while sending a Cover)

> **Given** the Admin session expired while the Admin was sending the form to create an Issue with a Cover
> **When** the Admin signs in again
> **Then** nothing was created; the form opens again with the year, number and chosen languages as the Admin entered them, and the Admin chooses the Cover picture again — the site never keeps a file sent without a valid Admin session (refines admin-login AC-09 for files)
>
> — `spec.md §5, AC-13, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] SCR-03 server page: `requireAdminPage`, resolve Issue by key (none → `notFound()`), language taken → render conflict state — `add/page.tsx`; client form — `add/add-variant-form.tsx`
- [ ] SCR-04 server page: resolve the variant id + state (none → `notFound()`), render current thumbnail — `cover/page.tsx`; client form sends to the variant-id URL — `cover/replace-cover-form.tsx`
- [ ] On success navigate to SCR-01 with `done=added` / `done=cover`; on 404 to SCR-01 with the gone notice
- [ ] Strings — `src/app/admin/_lib/strings.ts`
- [ ] Component tests per state — `single-cover-forms.test.tsx`

## Edge cases

| Case | Behaviour |
|---|---|
| SCR-03 opened for a language that already has a variant | conflict Alert with «Замінити її обкладинку», no picker |
| SCR-04 for a published variant | note «Читачі побачать нову обкладинку протягом хвилини» |
| SCR-04 refusal | current Cover still shown |
| key «2026-7» in the address | Admin «page not found» |

## Definition of Done

**Task DoD:** Component tests show SCR-03 and SCR-04 in every state of the manifest, including the conflict state that offers replacing the existing variant's Cover and the replace form keeping the current Cover on refusal.

- [ ] `single-cover-forms.test.tsx` covers every SCR-03 and SCR-04 state
- [ ] layout works at 375 px
- [ ] lint + typecheck clean
