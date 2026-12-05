---
id: T22
title: "Build the preview article page (SCR-10) with TagInput and the match select"
layer: "ui"
deps: ["T21"]
blocks: []
acs: ["AC-11", "AC-13b", "AC-15", "AC-19", "AC-20"]
files_hint: ["src/app/admin/issues/[key]/[lang]/articles/[ref]/page.tsx", "src/app/admin/issues/[key]/[lang]/articles/_components/tag-input.tsx", "src/app/admin/issues/[key]/[lang]/articles/actions.ts", "src/components/ui/textarea.tsx", "src/app/admin/_lib/strings.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T22 — Build the preview article page (SCR-10) with TagInput and the match select

## Place in the sequence

- **Blocked by:** T21 — Build the preview page (SCR-09) with PreviewRow and its join / exclude actions · **Blocks:** nothing — a leaf of the graph · **Wave:** 9.
- **Lane:** shares files with T20 (`src/app/admin/_lib/strings.ts`), T21 (`src/app/admin/issues/[key]/[lang]/articles/actions.ts`), T23 (`src/app/admin/issues/[key]/[lang]/articles/actions.ts`) — serialized with them, not parallel.

## Why (user story)

> **As an** Admin
> **I want** to give each article its tags and publish all of the variant's articles together
> **So that** the whole variant becomes readable and searchable in one step, with «Similar articles» working from day one
>
> — `spec.md §4, US-07, verbatim` · full text: [spec.md](../spec.md)

> **As an** Admin
> **I want** every article to carry the descriptions search engines and link previews use — a page title and a short description — filled in for me and editable before publishing
> **So that** each article shows up well in search engines and when shared, and brings new Readers to the paper
>
> — `spec.md §4, US-10, verbatim` · full text: [spec.md](../spec.md)

This task is where the Admin fixes one article — its title, text, tags, search-engine title and description, and which published article it replaces.

## Inlined context

> Address: `/admin/issues/<key>/<lang>/articles/<ref>`. `requireAdminPage` first. Server-rendered per request, `no-store`. Data: `PreviewArticleView`. Each block below is its own form posting `correctPreview` with the page's `version` and one `Correction` op; tag changes are saved at once by `TagInput`.
>
> | State | Trigger / condition |
> |---|---|
> | default | «← Усі статті», «Стаття 2 з 79». **Назва:** `Input` + «Зберегти назву» (`edit_title`). **Текст:** one `Textarea` per block — a sub-heading block labelled «Підзаголовок» — and before every block but the first «✂ Нова стаття з цього абзацу» (`split`, `atBlock`); «Зберегти текст» (`edit_text`). **Теги:** `TagInput` (`set_tags`). **Для пошукових систем:** «Назва» with a live counter «41/70», «Опис» `Textarea` with «148/160», «Зберегти» (`set_seo`). «Виключити статтю» (`exclude`) |
> | tag suggestions | after a short pause `suggestTags(variantId, text)` lists same-language used tags in their first spelling; Enter or a tap adds one; typing «бронхит» when «Бронхит» exists adds «Бронхит» |
> | replace | `match` present: «Попередня версія» — a native `<select>` of `matchOptions` in paper order plus «Нова стаття (без попередньої)»; a held option reads «… — зіставлено зі статтею 14»; changing it posts `set_match`; `Badge`s «Текст змінено — перевірте» / «Адреса зміниться»; note «Теги й опис для пошукових систем узято з попередньої версії» |
> | excluded | `default` `Alert` «Цю статтю виключено — її не буде опубліковано.» with «Повернути» |
> | success | `role="status"` «Збережено» by that block; `split`, `join_previous`, `exclude` return to SCR-09 at the row |
> | validation — search-engine fields | `aria-invalid` and «Має бути від 1 до 70 символів» / «від 1 до 160 символів», typed value kept, counter destructive; the rest was saved |
> | validation — issue number as a tag | «Номер випуску не може бути тегом: «№11»», chip not added |
> | conflict — match taken | `destructive` `Alert` «Цю статтю вже зіставлено зі статтею «Кашель у детей» — спершу змініть зіставлення там.» with a link to that article; the select returns to the current match |
> | conflict / not found / session ended | preview changed → SCR-09 notice; unknown `ref` → SCR-09; variant deleted → SCR-07 gone; `SessionEnded` → SCR-12 |
>
> — `screens.md` SCR-10, intro + states, abridged · full text: [screens.md](../screens.md)

> | `TagInput` (same folder, client) | Tag chips with remove, a text field that asks `suggestTags` while typing and adds on Enter or tap, saving through `set_tags` at once and showing the issue-number refusal (AC-13b). `Input` alone has no chips or suggestion list; the inventory has no combobox |
>
> — `screens.md` §New components, verbatim

> **Hard rule:** every Admin server action returns through `adminAction()` first; `Textarea` is added with `npx shadcn add textarea`; file text is rendered as React text, never HTML.
>
> — `src/app/admin/_lib/guard.ts` + `screens.md`, abridged

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Server actions in `articles/actions.ts`: `correctPreview` (T21) and `suggestTags(variantId, text)` → `adminAction(session => suggestTags(session.id, …))` (T14) → `string[] | SessionEnded`; page data `getPreviewArticle(variantId, session.id, ref)` (T13).

## Acceptance criteria

### AC-11 — happy path (correct the split)

> **Given** the Admin sees the preview of a Language variant
> **When** the Admin joins an article to the previous one, splits an article at a paragraph, edits a title or the text of an article (for example removes a letter writer's street address), or excludes a fragment that is not an article (for example the cover teaser lines)
> **Then** the preview shows the corrected articles, and only the corrected list, with the edited titles and texts, will be published
>
> — `spec.md §5, AC-11, verbatim` · full text: [spec.md](../spec.md)

### AC-13b — happy path (tagging)

> **Given** the Admin's preview of a Russian variant, where an article carries the rubric label «БРОНХИТ» in the Word file
> **When** the Admin adds tags to the articles
> **Then** the rubric label is already that article's tag — it counts for AC-13 without any action, and the Admin can remove or replace it — typing a tag suggests tags already used on Russian-variant articles, and «Бронхит», «БРОНХИТ» and « бронхит » count as the same tag, shown to the Admin in the spelling it was first saved with; the issue number is never a tag. Tags belong to one language (a Russian-variant tag is never matched with a Ukrainian-variant one) and are never shown to Readers — they only drive «Similar articles»
>
> — `spec.md §5, AC-13b, verbatim` · full text: [spec.md](../spec.md)

### AC-15 — domain invariant (one set of articles per variant)

> **Given** the Russian variant of Issue №11 already has 78 published articles
> **When** the Admin uploads a new Word file for the same variant
> **Then** the site warns that publishing will replace those 78 articles, and replaces them only after the Admin confirms at publishing; in the preview each new article is matched to its earlier version (by title and place in the paper) and the Admin can correct the match; a matched article keeps its tags and its search-engine title and description (AC-19) but takes its title and text from the new file, and the preview marks every matched article whose text differs from the published one so the Admin can re-check it (for example that personal details removed earlier have not come back, AC-11); if its title — and so its address — changed, its old address forever leads Readers to the new one; old articles with no match are removed (AC-07); no article of the old upload stays in search
>
> — `spec.md §5, AC-15, verbatim` · full text: [spec.md](../spec.md)

### AC-19 — happy path (search-engine description)

> **Given** the Admin's preview of a Language variant
> **When** the Admin opens an article in the preview
> **Then** the article already has a search-engine title (from its title and the paper's name) and a description (from its first sentences), both prefilled within the limits of AC-20 — cut at a whole word, and for the title the paper's name is dropped first — so the site's own prefill never blocks publishing; the Admin can edit both, and once published they are what search engines and link previews show for the article page; a link preview also shows the cover of the article's Language variant
>
> — `spec.md §5, AC-19, verbatim` · full text: [spec.md](../spec.md)

### AC-20 — error (description limits)

> **Given** the Admin edits an article's search-engine title or description
> **When** the title is empty or longer than 70 characters, or the description is empty or longer than 160 characters
> **Then** the site blocks publishing and shows the Admin which article and which field must be from 1 to 70 (title) or 1 to 160 (description) characters
>
> — `spec.md §5, AC-20, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `npx shadcn add textarea`.
- [ ] `articles/[ref]/page.tsx` — the blocks as separate forms with `version`; the match section only with `matchOptions`.
- [ ] `articles/_components/tag-input.tsx` — client; chips, debounce, suggestions list, Enter / tap adds, saves via `correctPreview` `set_tags`.
- [ ] `articles/actions.ts` — add `suggestTags`.
- [ ] `src/app/admin/_lib/strings.ts` — SCR-10 strings.
- [ ] Component tests; owner checks at 375 px.

## Edge cases

| Case | Behaviour |
|---|---|
| Unknown `ref` | Redirect to SCR-09 |
| Seo description 161 characters | Field message, value kept, title saved |
| Typing «№11» as a tag | Refusal under `TagInput`, chip not added |
| Selecting an option held by article 14 | Match-taken alert linking article 14 |
| Text block containing `<b>` | Shown literally in the `Textarea` |

## Definition of Done

- [ ] Component tests cover every SCR-10 state and every Edge case row
- [ ] `tests/admin-guard.test.ts` passes with the new files
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green; owner's 375 px check done
