---
id: T13
title: "Upload a Word file into this session's preview and read the preview views"
layer: "app"
deps: ["T1", "T5", "T6", "T7", "T8", "T9"]
blocks: ["T14", "T15", "T16"]
acs: ["AC-10", "AC-12", "AC-15", "AC-17"]
files_hint: ["src/modules/ingest/application/upload-variant-file.ts", "src/modules/ingest/application/get-preview.ts", "src/modules/ingest/application/ports.ts", "src/modules/ingest/infra/preview-store.ts", "src/modules/ingest/infra/compose.ts", "src/modules/ingest/server.ts", "src/modules/auth/application/check-session.ts", "src/app/admin/_lib/guard.ts", "tests/helpers/seed-preview.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T13 — Upload a Word file into this session's preview and read the preview views

## Place in the sequence

- **Blocked by:** T1 — Promote the three staged migrations and declare the seven tables in the issues, search and ingest schemas, T5 — Read a .docx into a paragraph list with a capped unzip and an entity-free streaming XML parse, T6 — Propose the split of a variant into articles from paragraph styles and formatting, T7 — Model the preview document with its corrections, search-engine prefill and publish rules, T8 — Match a re-upload's articles to the published ones and count what publishing will replace, T9 — Write a variant's article set in the publish transaction and read published articles, tags and counts · **Blocks:** T14 — Apply preview corrections and suggest tags through ingest use cases, T15 — Publish a variant all-or-nothing under the variant lock, with the publish check, T16 — Receive the Word file in the guarded upload route handler · **Wave:** 5.
- **Lane:** shares files with T14 (`src/modules/ingest/infra/compose.ts`), T15 (`src/modules/ingest/infra/compose.ts`) — serialized with them, not parallel.

## Why (user story)

> **As an** Admin
> **I want** to upload the Word file of one Language variant and see the articles the site found in it before anything is published
> **So that** I can correct a wrong split instead of publishing broken articles
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

This task turns an uploaded file into the Admin's preview — stored for this session only and never visible to Readers.

## Inlined context

> The `ingest` module keeps one preview row per Language variant (unique by variant id), referencing the Admin session that created it with `ON DELETE CASCADE`, so sign-out and the expiry clean-up remove it without any extra code. A preview is found only by the current session and the variant id; a preview of another (ended) session is never reopened, and a new upload for the variant replaces any older row. […] The preview refers to the variant by id, never by issue key (issue-create §5).
>
> — `adr/0002`, Decision outcome, abridged · full text: [adr/0002](../adr/0002-keep-the-preview-as-a-database-record-tied-to-the-admin-session.md)

> `version` — A fresh `newId()` on every write, including a replacing upload. A correction updates only `WHERE variant_id = ? AND session_id = ? AND version = ?`. No row updated → stale → `ConflictError` (Flow 6).
> This session's preview of a variant (Flows 5, 6, 7, 2): `WHERE variant_id = ? AND session_id = ?` → PK. A preview of another session is treated as absent.
>
> — `data-model.md` §Entities, `variant_preview`, abridged · full text: [data-model.md](../data-model.md)

> Order of checks: Admin session and same origin through `adminRoute()` (before the body is read) → declared body length (a file over 10 MB is refused without reading it) → the variant exists (AC-17) → the file is a .docx by its signature (an older .doc, .rtf or .odt is named) → capped unzip and entity-free streaming parse, one file at a time per process (ADR-0003) → the split proposal (no title found → refused) → for a Published variant, each new article matched to an earlier one (flow 7) → the preview row of this variant replaced, tied to this Admin session, with a new `version` (ADR-0002). On any refusal nothing changes in the variant and its published articles stay as they are (AC-12).
>
> — `contracts/openapi.yaml`, `uploadVariantFile` description, abridged · full text: [openapi.yaml](../contracts/openapi.yaml)

> **F-1 (accepted).** `variant_preview.session_id` needs the Admin session's id, but `checkSession` returns only `{ signedInAt, expiresAt }` (`src/modules/auth/application/check-session.ts`) and `AdminSession` in `guard.ts` mirrors it. Add `id` (the `admin_session.id`, already on `StoredSession`) to the valid result and to `AdminSession`. This is additive: current callers ignore it.
>
> — `contracts/api-sync-report.md §C`, Findings for `implement`, verbatim · full text: [api-sync-report.md](../contracts/api-sync-report.md)

```ts
type PreviewView = { variantId; version; issue: IssueRef; language: Language; replaces: number | null;
  articles: PreviewArticle[];                                  // paper order, excluded fragments included (marked)
  removed: Array<{ articleId: string; title: string }> };      // replacement only
type PreviewArticle = { ref; title; beginning; length: number; tags: string[]; fragment; excluded;
  match: PreviewMatch | null; problems: Array<'no_tag' | 'seo_title' | 'seo_description'> };
type PreviewArticleView = { variantId; version; issue; language; ref; title; body: Block[]; excluded; tags;
  seoTitle; seoDescription; match: PreviewMatch | null;
  matchOptions: Array<{ articleId; title; position; heldByRef: string | null }> | null };
```
— `contracts/api-sync-report.md §C`, abridged

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

| Table | Columns | Change |
|---|---|---|
| `variant_preview` | `variant_id` PK, `session_id`, `version` uuid, `document` jsonb | upsert `ON CONFLICT (variant_id) DO UPDATE` with a fresh `version`; read by (`variant_id`, `session_id`) |

— `data-model.md` §Entities, `variant_preview`, abridged · full text: [data-model.md](../data-model.md)

## API contract

`uploadVariantFile` is the use case behind `POST /admin/api/variants/{variantId}/articles` (route in T16). Its result maps to `200 PreviewCreated { preview: { variant_id, version, article_count ≥ 1, replaces: integer | null } }`; refusals → `400 FileValidationError` (`details.file.reason`), missing variant → `404 not_found`.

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

### AC-17 — cross-context (an Issue must exist first)

> **Given** the Admin is signed in, and Issue №12 or its Ukrainian Language variant has not been created yet
> **When** the Admin tries to upload articles for that variant
> **Then** the site does not accept the upload and tells the Admin to create the Issue and its variant with a cover first (roadmap step 3)
>
> — `spec.md §5, AC-17, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] F-1: add `id` to `checkSession`'s valid result (`src/modules/auth/application/check-session.ts`) and to `AdminSession` (`src/app/admin/_lib/guard.ts`).
- [ ] `ports.ts` — `PreviewStore` (`get(variantId, sessionId)`, `put(...)` → new version, `update(variantId, sessionId, version, doc)` → new version | stale, `delete`), `DocxReader`, `VariantLookup` (issues `variantById`), `PublishedArticles` (T9).
- [ ] `infra/preview-store.ts` — Drizzle store per the data-model rules.
- [ ] `upload-variant-file.ts` — the order of checks after the route's own (variant → read → propose → `fromProposal` → `matchToPublished` when published → `put`).
- [ ] `get-preview.ts` — `getPreview(variantId, sessionId)` → `PreviewView | null`; `getPreviewArticle(variantId, sessionId, ref)` → `PreviewArticleView | null`.
- [ ] `compose.ts` + `server.ts`; `tests/helpers/seed-preview.ts` (`seedPreview(db, { variantId, sessionId, document? })`, reuses `tests/helpers/auth-session.ts`).
- [ ] Timing test: the sample file to a stored preview ≤ 30 s, skipped when absent.

## Edge cases

| Case | Behaviour |
|---|---|
| Variant id unknown or deleted meanwhile | `NotFoundError`; nothing stored |
| `no_titles`, `legacy_format`, `not_docx`, `unreadable` | `ValidationError` with the reason; an existing preview of the variant is kept |
| Second upload in the same session | Same row replaced, new `version` |
| Preview row of another (ended) session for this variant | Treated as absent; the upload replaces it |
| Variant with 78 published articles | `replaces: 78`, every article carries its match or none |
| Unknown `ref` in `getPreviewArticle` | null |

## Definition of Done

- [ ] Integration tests cover every Edge case row
- [ ] Sample-file timing ≤ 30 s (run locally)
- [ ] Nothing of a preview is readable through `@/modules/issues` or `@/modules/search`
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
