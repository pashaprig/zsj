---
id: T14
title: "Apply preview corrections and suggest tags through ingest use cases"
layer: "app"
deps: ["T9", "T13"]
blocks: ["T21"]
acs: ["AC-11", "AC-13b", "AC-15", "AC-19", "AC-20"]
files_hint: ["src/modules/ingest/application/correct-preview.ts", "src/modules/ingest/application/suggest-tags.ts", "src/modules/ingest/server.ts", "src/modules/ingest/infra/compose.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T14 — Apply preview corrections and suggest tags through ingest use cases

## Place in the sequence

- **Blocked by:** T9 — Write a variant's article set in the publish transaction and read published articles, tags and counts, T13 — Upload a Word file into this session's preview and read the preview views · **Blocks:** T21 — Build the preview page (SCR-09) with PreviewRow and its join / exclude actions · **Wave:** 6.
- **Lane:** shares files with T13 (`src/modules/ingest/server.ts`), T15 (`src/modules/ingest/server.ts`) — serialized with them, not parallel.

## Why (user story)

> **As an** Admin
> **I want** to upload the Word file of one Language variant and see the articles the site found in it before anything is published
> **So that** I can correct a wrong split instead of publishing broken articles
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

> **As an** Admin
> **I want** every article to carry the descriptions search engines and link previews use — a page title and a short description — filled in for me and editable before publishing
> **So that** each article shows up well in search engines and when shared, and brings new Readers to the paper
>
> — `spec.md §4, US-10, verbatim` · full text: [spec.md](../spec.md)

This task saves each correction the Admin makes in the preview at once, safely against a stale tab, and offers tags the paper already uses.

## Inlined context

```ts
correctPreview(variantId: string, version: string, correction: Correction): Promise<CorrectResult | SessionEnded>;
type CorrectResult =
  | { ok: true; version: string }
  | { ok: false; code: 'validation_error'; version: string | null; errors: CorrectionError[] }
                                          // version non-null: the rest of the correction was saved (flow 6)
  | { ok: false; code: 'conflict'; reason: 'preview_changed' }    // stale version, or no preview of this session (flow 6)
  | { ok: false; code: 'conflict'; reason: 'match_taken'; heldBy: PreviewRef }   // one earlier article per new one (flow 7)
  | { ok: false; code: 'not_found' };                             // the variant was deleted meanwhile → list of Issues
// Tag suggestions — the variant's language only, tags at least one article uses, matched by key (case and spaces ignored).
suggestTags(variantId: string, text: string): Promise<string[] | SessionEnded>;   // tag.name, first saved spelling; a short list
```
— `contracts/api-sync-report.md §C`, Admin server actions, verbatim · full text: [api-sync-report.md](../contracts/api-sync-report.md)

> UI->>S: apply the correction with the preview version the page was opened on
> alt session ended … refused, nothing changes · else the variant was deleted meanwhile → variant gone · else the preview changed since this page was opened (another tab, a new file) → stale, nothing changes · else a search-engine title empty or over 70 characters, or a description empty or over 160 → field out of limits, the rest of the correction saved · else valid → S->>D: writes the corrected preview with a new version
>
> — `sad.md §6`, Flow 6, abridged · full text: [sad.md](../sad.md)

> A correction updates only `WHERE variant_id = ? AND session_id = ? AND version = ?`. No row updated → stale → `ConflictError` (Flow 6).
>
> — `data-model.md` §Entities, `variant_preview.version`, abridged · full text: [data-model.md](../data-model.md)

> **Hard rule:** the session check (`adminAction`) stays in the server action (T21, T22); the use case takes the session id as an argument and never reads cookies.
>
> — `sad.md §8`, Authorization, abridged · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

`variant_preview` — conditional update by (`variant_id`, `session_id`, `version`), new `version` on success. Reads `tag` through T9's `existingTagNames` / `tagSuggestions`. No schema change.

## API contract

Internal — the use cases behind the server actions `correctPreview` and `suggestTags` (actions themselves in T21 / T22). `SessionEnded` is added by the action, not here.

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

- [ ] `correct-preview.ts` — `correctPreview(sessionId, variantId, version, correction)`: variant gone → `not_found`; load this session's preview; version mismatch / none → `conflict preview_changed`; `set_match` → `setMatch` (T8), else `applyCorrection` (T7) with `existingTagNames(language, keys)`; store with the version guard; map `CorrectionError[]` to `validation_error` with the new version.
- [ ] `suggest-tags.ts` — `suggestTags(sessionId, variantId, text)` → `tagSuggestions(variant.language, text)`; empty text → [].
- [ ] Wire in `compose.ts` / `server.ts`; integration tests with `seedPreview`.

## Edge cases

| Case | Behaviour |
|---|---|
| Version from before another tab's correction | `conflict preview_changed`; nothing written |
| Preview replaced by a new upload | `conflict preview_changed` |
| `set_seo` with a 71-char title, valid description | `validation_error` with non-null version; description saved |
| `set_tags` with «№11» and «Кашель» | `validation_error`; «Кашель» saved |
| `set_match` to a held article | `conflict match_taken` with `heldBy` |
| Variant deleted after the page opened | `not_found` |
| `suggestTags` «каш» on a ru variant | Used ru tags starting with/containing «каш», never uk ones |

## Definition of Done

- [ ] Integration tests cover every Edge case row
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
