---
id: T23
title: "Build the publish confirmation (SCR-11) and the publish notices on the list of Issues"
layer: "ui"
deps: ["T15", "T21"]
blocks: []
acs: ["AC-13", "AC-14", "AC-15", "AC-16"]
files_hint: ["src/app/admin/issues/[key]/[lang]/articles/publish/page.tsx", "src/app/admin/issues/[key]/[lang]/articles/publish/publish-form.tsx", "src/app/admin/issues/[key]/[lang]/articles/actions.ts", "src/app/admin/issues/page.tsx", "src/app/admin/_lib/strings.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T23 — Build the publish confirmation (SCR-11) and the publish notices on the list of Issues

## Place in the sequence

- **Blocked by:** T15 — Publish a variant all-or-nothing under the variant lock, with the publish check, T21 — Build the preview page (SCR-09) with PreviewRow and its join / exclude actions · **Blocks:** nothing — a leaf of the graph · **Wave:** 9.
- **Lane:** shares files with T20 (`src/app/admin/_lib/strings.ts`), T21 (`src/app/admin/issues/[key]/[lang]/articles/actions.ts`), T22 (`src/app/admin/issues/[key]/[lang]/articles/actions.ts`) — serialized with them, not parallel.

## Why (user story)

> **As an** Admin
> **I want** to give each article its tags and publish all of the variant's articles together
> **So that** the whole variant becomes readable and searchable in one step, with «Similar articles» working from day one
>
> — `spec.md §4, US-07, verbatim` · full text: [spec.md](../spec.md)

> **As an** Admin
> **I want** to upload a corrected Word file for a variant that is already published and replace its articles after confirming
> **So that** fixing a typo doesn't leave duplicates in search or break the links Readers already shared
>
> — `spec.md §4, US-08, verbatim` · full text: [spec.md](../spec.md)

This task is the Admin's last step — they see exactly what publishing will do, confirm once, and land on the list of Issues with the number of articles published.

## Inlined context

> Address: `/admin/issues/<key>/<lang>/articles/publish`. `requireAdminPage` first. A **page of its own**, not a dialog — as issue-create's delete confirmation: it works without JavaScript, fits 375 px without an overlay, needs no new primitive, and the browser's «back» is a cancel. On open the page runs `PublishCheck`; the form is an `AdminForm` around `publishVariant(variantId, version)` with `version` as a hidden field, so exactly the confirmed preview is published.
>
> | State | Trigger / condition |
> |---|---|
> | first publish | `ready`, `replaces: null`: h1 «Опублікувати статті №11, 2026 — російська версія?»; `destructive` `Alert` «80 статей стануть публічними: з'являться в пошуку, в архіві та за своїми адресами. Скасувати публікацію неможливо.»; «Так, опублікувати» and «Скасувати» |
> | replace | `ready` with counts: «78 опублікованих статей буде замінено 79 новими. 3 буде видалено — їхні адреси стануть «сторінку не знайдено». У 5 статей зміниться адреса — старі адреси вестимуть на нові. Скасувати неможливо.» (lines without a count are left out) |
> | pending | «Публікую… (до 2 хвилин)», both buttons disabled |
> | cancel | «Скасувати» or back → SCR-09, nothing changed |
> | redirect | `blocked` → SCR-09 blocked; `no_preview` → SCR-08 |
> | after submit | `ok` → SCR-07 success «Опубліковано 80 статей — №11, 2026, російська версія» at the Issue; `validation_error` → SCR-09 blocked; `preview_changed` → SCR-09 conflict; `internal_error` → SCR-09 failed; `not_found` → SCR-07 «Цієї версії вже немає — жодна стаття не стала публічною»; `SessionEnded` → SCR-12 |
>
> — `screens.md` SCR-11 + SCR-07 changes, abridged · full text: [screens.md](../screens.md)

> **Hard rule:** every Admin server action returns through `adminAction()` first; a request without a valid Admin session is refused and changes nothing (AC-16).
>
> — `sad.md §8`, Authorization, abridged · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Page data `checkPublish(session.id, variantId)` → `PublishCheck` (T15). Server action `publishVariant(variantId, version)` in `articles/actions.ts` → `adminAction(session => publishVariant(session.id, …))` → `PublishResult | SessionEnded`.

## Acceptance criteria

### AC-13 — domain invariant (every article has a tag)

> **Given** the Admin's preview has articles, and some of them have no tag
> **When** the Admin tries to publish the variant
> **Then** the site blocks publishing, names the articles that still need a tag, and explains that every article must have at least one tag
>
> — `spec.md §5, AC-13, verbatim` · full text: [spec.md](../spec.md)

### AC-14 — happy path (publish)

> **Given** every article in the preview has at least one tag
> **When** the Admin publishes the variant
> **Then** all its articles become readable, appear in search and in the variant's «More from this issue» lists at the same time, and the Admin sees how many articles were published; if publishing cannot complete, no article of this upload becomes public and the Admin's preview with its corrections and tags is kept to retry within the same Admin session (AC-10)
>
> — `spec.md §5, AC-14, verbatim` · full text: [spec.md](../spec.md)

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

## Checklist

- [ ] `articles/publish/page.tsx` — `requireAdminPage`; `checkPublish`; redirects for `blocked` / `no_preview`; the confirmation text from the counts.
- [ ] `articles/publish/publish-form.tsx` — `AdminForm`, hidden `version`, pending state.
- [ ] `articles/actions.ts` — `publishVariant` action and its result → redirect map.
- [ ] `src/app/admin/issues/page.tsx` — the success and gone notices (pattern of the existing `issues.done.*` notices).
- [ ] `src/app/admin/_lib/strings.ts` — SCR-11 + `issues.done.published` + the gone reason.
- [ ] Component tests; owner checks at 375 px.

## Edge cases

| Case | Behaviour |
|---|---|
| Replace with 0 removed and 0 address changes | Only the «буде замінено» line |
| Double click on «Так, опублікувати» | One submit (buttons disabled); a second arrives stale → conflict |
| Opened after the preview was published in another tab | `no_preview` → SCR-08 |

## Definition of Done

- [ ] Component tests cover every SCR-11 state, the SCR-07 notices and every Edge case row
- [ ] `tests/admin-guard.test.ts` passes
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green; owner's 375 px check done
