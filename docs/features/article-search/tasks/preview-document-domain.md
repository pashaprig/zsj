---
id: T7
title: "Model the preview document with its corrections, search-engine prefill and publish rules"
layer: "domain"
deps: ["T2", "T6"]
blocks: ["T8", "T13"]
acs: ["AC-11", "AC-13", "AC-13b", "AC-19", "AC-20"]
files_hint: ["src/modules/ingest/domain/preview-document.ts", "src/modules/ingest/domain/corrections.ts", "src/modules/ingest/domain/seo-prefill.ts", "src/modules/ingest/domain/publish-rules.ts", "src/modules/ingest/index.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T7 — Model the preview document with its corrections, search-engine prefill and publish rules

## Place in the sequence

- **Blocked by:** T2 — Add slug, tag key, article body and reading-order rules to issues/domain, T6 — Propose the split of a variant into articles from paragraph styles and formatting · **Blocks:** T8 — Match a re-upload's articles to the published ones and count what publishing will replace, T13 — Upload a Word file into this session's preview and read the preview views · **Wave:** 3.
- **Lane:** shares files with T8 (`src/modules/ingest/domain/preview-document.ts`) — serialized with them, not parallel.

## Why (user story)

> **As an** Admin
> **I want** to upload the Word file of one Language variant and see the articles the site found in it before anything is published
> **So that** I can correct a wrong split instead of publishing broken articles
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

> **As an** Admin
> **I want** to give each article its tags and publish all of the variant's articles together
> **So that** the whole variant becomes readable and searchable in one step, with «Similar articles» working from day one
>
> — `spec.md §4, US-07, verbatim` · full text: [spec.md](../spec.md)

This task is the Admin's preview as data — the pure functions that build it from the proposal, apply every correction and decide whether it may be published.

## Inlined context

> The document holds the parsed paragraphs, the proposed and corrected article boundaries, edited titles and texts, tags, search-engine fields and, in a re-upload, the match to each published article. Each correction loads the document, applies a pure function from `ingest/domain`, and stores it back with a version number, so a correction sent from a stale tab is refused instead of silently overwriting a newer one.
>
> — `adr/0002`, Decision outcome, abridged · full text: [adr/0002](../adr/0002-keep-the-preview-as-a-database-record-tied-to-the-admin-session.md)

```ts
type Correction =
  | { op: 'join_previous'; ref: string }                          // AC-11
  | { op: 'split'; ref: string; atBlock: number }                 // AC-11: the block that starts the new article
  | { op: 'exclude'; ref: string; excluded: boolean }             // AC-11 (false puts it back)
  | { op: 'edit_title'; ref: string; title: string }              // AC-11
  | { op: 'edit_text'; ref: string; body: Block[] }               // AC-11, e.g. drop a street address
  | { op: 'set_tags'; ref: string; tags: string[] }               // AC-13b
  | { op: 'set_seo'; ref: string; seoTitle: string; seoDescription: string }   // AC-19, AC-20
  | { op: 'set_match'; ref: string; articleId: string | null };   // AC-15, flow 7  (→ T8)
type SeoFieldError = { ref: string; title: string; field: 'seo_title' | 'seo_description'; rule: 'length' };
type CorrectionError = SeoFieldError | { ref: string; title: string; field: 'tags'; rule: 'issue_number'; tag: string };
// PreviewArticle.problems: Array<'no_tag' | 'seo_title' | 'seo_description'>   — what still blocks publishing (AC-13, AC-20)
```
— `contracts/api-sync-report.md §C`, `Correction`, `CorrectionError`, `PreviewArticle`, abridged · full text: [api-sync-report.md](../contracts/api-sync-report.md)

> S->>S: applies the correction, a tag matching an existing ru tag by case and spaces takes its first saved spelling, the issue number is refused as a tag
> […] else a search-engine title empty or over 70 characters, or a description empty or over 160 — S-->>UI: field out of limits, the rest of the correction saved
>
> — `sad.md §6`, Flow 6, abridged · full text: [sad.md](../sad.md)

> **Prefill anchor:** the preview-article wireframe shows the search-engine title «Бронхит: как помочь себе — ЗОЖ» — the article title, a dash and the paper's short name (ЗОЖ for Russian, ЗСЖ for Ukrainian).
>
> — `screens.md` SCR-10 wireframe, abridged · full text: [screens.md](../screens.md)

> **Hard rule:** `domain/` — pure types and rules: no I/O, no `next/*`, no Drizzle.
>
> — `CLAUDE.md` §Code layout, verbatim

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes. (The document is stored whole as `variant_preview.document` jsonb by T13.)

## API contract

Internal — no API surface. Types and limits (`SEO_TITLE_MAX = 70`, `SEO_DESCRIPTION_MAX = 160`, `Correction`, `CorrectionError`) exported from the isomorphic `@/modules/ingest` for Admin client components.

## Acceptance criteria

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

### AC-13b — happy path (tagging)

> **Given** the Admin's preview of a Russian variant, where an article carries the rubric label «БРОНХИТ» in the Word file
> **When** the Admin adds tags to the articles
> **Then** the rubric label is already that article's tag — it counts for AC-13 without any action, and the Admin can remove or replace it — typing a tag suggests tags already used on Russian-variant articles, and «Бронхит», «БРОНХИТ» and « бронхит » count as the same tag, shown to the Admin in the spelling it was first saved with; the issue number is never a tag. Tags belong to one language (a Russian-variant tag is never matched with a Ukrainian-variant one) and are never shown to Readers — they only drive «Similar articles»
>
> — `spec.md §5, AC-13b, verbatim` · full text: [spec.md](../spec.md)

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

- [ ] `preview-document.ts` — `PreviewDocument` (paragraphs as body blocks, articles with stable `ref`, title, block range or edited body, tags, seo fields, `fragment`, `excluded`, `match` slot for T8) and `fromProposal(proposal, paragraphs, language)` — rubric label as the first tag, seo fields prefilled.
- [ ] `seo-prefill.ts` — `prefillSeoTitle(title, language)`: `«<title> — ЗОЖ|ЗСЖ»`, dropping the paper name first when over 70, then cutting the title at a whole word; `prefillSeoDescription(body)`: first sentences, cut at a whole word to ≤ 160.
- [ ] `corrections.ts` — `applyCorrection(doc, correction, { existingTagNames })` for every op except `set_match`; returns the new doc plus `CorrectionError[]` (seo and issue-number errors keep the rest of the correction).
- [ ] Issue-number rule: a tag whose `tagKey` reads as an issue number (`№11`, `11`, `№7–8`) is refused — breakdown decision, pin in tests.
- [ ] `publish-rules.ts` — `checkPublish(doc)` → `{ untagged: PreviewRef[], seo: SeoFieldError[] }` over non-excluded articles; `problemsOf(article)`.

## Edge cases

| Case | Behaviour |
|---|---|
| `join_previous` on the first article / `split` at block 0 | `ValidationError` (the UI never offers it) |
| `edit_text` that empties every block | `ValidationError`; an emptied single block is dropped |
| `set_tags` `["бронхит", "БРОНХИТ "]` while `Бронхит` exists in ru | One tag `Бронхит` |
| `set_tags` with «№11» | The other tags saved, error `issue_number` for «№11» |
| `set_seo` title 0 or 71 chars, description 161 | Field error per field, the valid field saved |
| A title whose prefill exceeds 70 even without the paper name | Cut at a whole word to ≤ 70 |
| Excluded article without a tag | Not named by `checkPublish` |

## Definition of Done

- [ ] Unit tests cover every Edge case row and each correction op's happy path
- [ ] Prefill never exceeds 70 / 160 on any article of a 300-title synthetic list
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
