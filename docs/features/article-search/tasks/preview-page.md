---
id: T21
title: "Build the preview page (SCR-09) with PreviewRow and its join / exclude actions"
layer: "ui"
deps: ["T14", "T20"]
blocks: ["T22", "T23"]
acs: ["AC-10", "AC-11", "AC-13", "AC-15", "AC-16"]
files_hint: ["src/app/admin/issues/[key]/[lang]/articles/page.tsx", "src/app/admin/issues/[key]/[lang]/articles/_components/preview-row.tsx", "src/app/admin/issues/[key]/[lang]/articles/actions.ts", "src/components/ui/badge.tsx", "src/app/admin/_lib/strings.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T21 — Build the preview page (SCR-09) with PreviewRow and its join / exclude actions

## Place in the sequence

- **Blocked by:** T14 — Apply preview corrections and suggest tags through ingest use cases, T20 — Build the upload page (SCR-08) and link it from the list of Issues · **Blocks:** T22 — Build the preview article page (SCR-10) with TagInput and the match select, T23 — Build the publish confirmation (SCR-11) and the publish notices on the list of Issues · **Wave:** 8.
- **Lane:** shares files with T20 (`src/app/admin/issues/[key]/[lang]/articles/page.tsx`), T22 (`src/app/admin/issues/[key]/[lang]/articles/actions.ts`), T23 (`src/app/admin/issues/[key]/[lang]/articles/actions.ts`) — serialized with them, not parallel.

## Why (user story)

> **As an** Admin
> **I want** to upload the Word file of one Language variant and see the articles the site found in it before anything is published
> **So that** I can correct a wrong split instead of publishing broken articles
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

This task shows the Admin the articles the site found, in paper order, and lets them join, exclude and spot what still blocks publishing.

## Inlined context

> Address: `/admin/issues/<key>/<lang>/articles` when this Admin session holds a preview of the variant (ADR-0002); optional notices in the address after an action (`?notice=blocked|stale|failed`). `requireAdminPage` first. Server-rendered per request, `no-store`. Data: `PreviewView`. Every correction is a small form posting a server action `correctPreview(variantId, version, correction)` that applies at once — there is no separate «save»; the page re-renders with the new `version`. **Nothing of it is visible to Readers** (AC-16).
>
> | State | Trigger / condition |
> |---|---|
> | default | h1 «№11, 2026 — рос.: перегляд статей»; summary «80 статей · 3 без тегу · 1 виключено»; «Опублікувати» (→ SCR-11) and «Завантажити інший файл» (→ SCR-08 `?new=1`). One `PreviewRow` per article: «12.», title link (→ SCR-10), beginning (2 lines), «4 120 знаків», tags as text or `Badge` «Без тегу» / «SEO-назва» / «SEO-опис»; actions «↑ Приєднати до попередньої» (`join_previous`; absent on the first row) and «Виключити» (`exclude`) |
> | fragment / excluded | `fragment: true` → `Badge` «Схоже, не стаття»; `excluded: true` → muted, «Не буде опубліковано» and «Повернути» |
> | replace | `replaces` is a number: `destructive` `Alert` «Публікація замінить 78 опублікованих статей.»; rows show «Замінює: <earlier title>» or `Badge` «Нова стаття», `Badge`s «Текст змінено — перевірте» / «Адреса зміниться»; after the rows «Буде видалено (3)» lists `removed` |
> | pending | the clicked button disabled, «…» |
> | validation — publishing blocked | `destructive` `Alert` at the top, focus on it: «Не можна опублікувати:» + «Без тегу — кожна стаття має мати хоча б один тег:» with each untagged title as a link to its SCR-10, and the seo field list likewise |
> | conflict — preview changed | the **current** preview with a `default` `Alert` «Перегляд змінився в іншій вкладці або новим файлом. Показано поточний — перевірте й повторіть дію.» |
> | error — publishing failed | `destructive` `Alert` «Не вдалося опублікувати. Жодна стаття не стала публічною (опубліковані раніше лишилися як були). Перегляд з усіма виправленнями й тегами збережено — спробуйте ще раз.» |
> | variant gone / session ended | → SCR-07 `error — gone` / → SCR-12 (expired) |
>
> — `screens.md` SCR-09, intro + states, abridged · full text: [screens.md](../screens.md)

> If every article is excluded, «Опублікувати» is disabled with the hint «Немає статей для публікації». Row actions are plain forms with buttons, so they work without JavaScript; each sends the page's `version`. Text from the file is rendered as React text, never HTML.
>
> — `screens.md` SCR-09 notes, abridged

> **Hard rule:** every Admin server action returns through `adminAction()` as its first statement; the structural test (`tests/admin-guard.test.ts`) fails the build when one forgets. `Badge` is added with `npx shadcn add badge`, not hand-rolled.
>
> — `src/app/admin/_lib/guard.ts` + `screens.md` §shadcn primitives, abridged

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Server action `correctPreview(variantId, version, correction)` in `articles/actions.ts` → `adminAction(session => correctPreview(session.id, …))` from `@/modules/ingest/server` (T14) → `CorrectResult | SessionEnded`; `getPreview(variantId, session.id)` (T13) for the page.

## Acceptance criteria

### AC-10 — happy path

> **Given** the Admin is signed in and Issue №11 exists with its Russian Language variant and cover
> **When** the Admin uploads the Russian variant's Word file
> **Then** the Admin sees a preview of the articles the site found — for each its title, the beginning of its text and its length — in the order of the paper, and nothing is visible to Readers yet. The preview, with its corrections and tags, lasts only for the Admin's current Admin session — it is lost on sign-out or when the session ends; a variant has at most one preview, and uploading another file for it replaces the current preview
>
> — `spec.md §5, AC-10, verbatim` · full text: [spec.md](../spec.md)

### AC-11 — happy path (correct the split)

> **Given** the Admin sees the preview of a Language variant
> **When** the Admin joins an article to the previous one, splits an article at a paragraph, edits a title or the text of an article (for example removes a letter writer's street address), or excludes a fragment that is not an article (for example the cover teaser lines)
> **Then** the preview shows the corrected articles, and only the corrected list, with the edited titles and texts, will be published
>
> — `spec.md §5, AC-11, verbatim` · full text: [spec.md](../spec.md)

### AC-13 — domain invariant (every article has a tag)

> **Given** the Admin's preview has articles, and some of them have no tag
> **When** the Admin tries to publish the variant
> **Then** the site blocks publishing, names the articles that still need a tag, and explains that every article must have at least one tag
>
> — `spec.md §5, AC-13, verbatim` · full text: [spec.md](../spec.md)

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

- [ ] `npx shadcn add badge`.
- [ ] `articles/page.tsx` — the preview branch (replacing T20's stub): `PreviewView`, summary, notices from `?notice=`, the actions.
- [ ] `articles/_components/preview-row.tsx` — one row, its forms carrying `version`.
- [ ] `articles/actions.ts` — `correctPreview` action; maps results to a redirect with `?notice=` or SCR-07 / SCR-12.
- [ ] `src/app/admin/_lib/strings.ts` — SCR-09 strings.
- [ ] Component tests; owner checks at 375 px.

## Edge cases

| Case | Behaviour |
|---|---|
| First row | No «Приєднати» |
| Every article excluded | «Опублікувати» disabled, hint shown |
| Correction answers `preview_changed` | Page shows the current preview + the notice |
| A title with `<i>` | Shown literally |

## Definition of Done

- [ ] Component tests cover every SCR-09 state and every Edge case row
- [ ] `tests/admin-guard.test.ts` passes with `actions.ts`
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green; owner's 375 px check done
