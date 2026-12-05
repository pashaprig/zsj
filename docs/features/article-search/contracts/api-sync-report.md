---
updated_at: "2026-12-05"
contract: openapi.yaml
contract_form: openapi   # one internal Admin route; sad.md target_surfaces [web-frontend] — see «Interface kind»
---

# API sync report — article-search

> Contract: [openapi.yaml](openapi.yaml) · Sources: [data-model.md](../data-model.md), [sad.md](../sad.md) §2/§4/§5/§6/§7/§8, [spec.md](../spec.md) §4/§5/§6/§6.1, [CONTEXT.md](../CONTEXT.md), ADRs [0001](../adr/0001-own-articles-in-issues-and-passages-in-search-publish-in-one-transaction.md), [0002](../adr/0002-keep-the-preview-as-a-database-record-tied-to-the-admin-session.md), [0003](../adr/0003-read-the-docx-xml-directly-and-propose-the-split-from-paragraph-styles.md), [0004](../adr/0004-search-paragraph-passages-by-vector-similarity-and-show-the-best-one-as-the-excerpt.md), [0005](../adr/0005-limit-searches-with-an-in-memory-minute-window-and-a-database-monthly-count.md), [0006](../adr/0006-keep-every-published-article-address-in-a-register-that-outlives-its-article.md), [`src/shared/errors/index.ts`](../../../../src/shared/errors/index.ts), [`src/app/admin/_lib/guard.ts`](../../../../src/app/admin/_lib/guard.ts), [`src/app/admin/api/_lib/upload.ts`](../../../../src/app/admin/api/_lib/upload.ts). Precedent: [issue-create contract](../../issue-create/contracts/api-sync-report.md).

**Interface kind.** Read from `sad.md` frontmatter `target_surfaces: [web-frontend]` (not re-derived). A `web-frontend` surface normally authors no contract, and sad.md §4 says no `backend-service` contract for outside clients is written. This feature still has one HTTP route handler: the Word upload (`src/app/admin/api/variants/[variantId]/articles/route.ts`, sad.md §5), because server actions accept at most 1 MB (issue-create ADR-0005). Its multipart body and typed refusals are the seam between the upload form and the server, so it is written down as an **internal** contract, called only by the site's own upload page. Everything else — the search page, the article page, «page not found», the Admin preview pages and the correction, tag-suggestion and publish server actions — is not an HTTP endpoint of its own; their shapes are in §C, so `screens`, `tasks` and `implement` share one shape. There is no async flow (publish runs inside the Admin's request, sad.md §4), so there is no `events.md`.

**Deviations from the skill defaults** (by repo convention, as in issue-create):

| Default | Used here | Source |
|---|---|---|
| Envelope `{code, message, details?}` | `{ error: { code, message, details? } }` | CLAUDE.md Errors; `ErrorEnvelope` in `src/shared/errors` |
| `code` = `module.error_name` | flat codes `validation_error`, `unauthorized`, `not_found`, `conflict`, `internal_error`; the reason goes in `details` (route) or `reason` (server-action result) | `src/shared/errors` (the repo's error registry) |
| BearerAuth | cookie `zsj_admin` + same-origin check | admin-login ADR-0001, ADR-0002; `adminRoute` / `refuseRoute` |
| `/api/v1/…` versioning | `/admin/api/…` | one app, no outside consumer; nginx widens the body limit on this route only (sad.md §7) |
| Cursor pagination | none | no list endpoint; the result list is capped at 10 (AC-01) and lives on a page (§C) |
| `Idempotency-Key` on retriable writes | none | no async actor; a resend replaces the variant's one preview (AC-10, data-model `variant_preview` PK) |

## A. Field origins

### `openapi.yaml` — `uploadVariantFile`

| schema_path | origin | confidence |
|---|---|---|
| uploadVariantFile.variantId (path) | data-model.md → `issue_variant.id` (uuid); sad.md §5 route path `variants/[variantId]/articles`; by id, not key: issue-create ADR-0006 | high |
| uploadVariantFile.file | spec AC-10, AC-12 (.docx, ≤ 10 MB); sad.md flow 5; never stored: CLAUDE.md Storage, sad.md §8 Logging | high |
| FileError.reason `file_required` | derived — the multipart form has no file (the issue-create `cover_required` precedent) | medium |
| FileError.reason `file_too_large` | spec AC-12 «larger than 10 MB»; sad.md flow 5 | high |
| FileError.reason `legacy_format` + `format` | spec AC-12 «an older .doc, .rtf or .odt file is rejected with a request to re-save it as .docx»; ADR-0003 «is named» | high |
| FileError.reason `not_docx` | spec AC-12 «not a Word document in the .docx format»; ADR-0003 signature check | high |
| FileError.reason `unreadable` | spec AC-12 «cannot be read»; ADR-0003 caps, DTD refusal | high |
| FileError.reason `no_titles` | spec AC-12 «finds no article titles»; ADR-0003 | high |
| FileValidationError.details.body `malformed` | `src/app/admin/api/_lib/upload.ts` `parseForm` (repo precedent) | high |
| PreviewSummary.variant_id | data-model.md → `variant_preview.variant_id` (PK, FK → `issue_variant.id`) | high |
| PreviewSummary.version | data-model.md → `variant_preview.version` (uuid, fresh on every write) | high |
| PreviewSummary.article_count | derived — the number of articles in `variant_preview.document`; ≥ 1 because `no_titles` refuses otherwise | medium |
| PreviewSummary.replaces | derived — count of `article` rows of the variant (issues' `ArticleCounts`, sad.md §5); spec AC-15 «will replace those 78 articles» | medium |
| 200 `Cache-Control: no-store` | `upload.ts` `json()` (repo precedent); sad.md §8 Caching | high |

### §C — non-HTTP surfaces (same discipline)

| schema_path | origin | confidence |
|---|---|---|
| search page `q` | spec AC-02 (1–200 characters with some text), query rule under AC-03b; sad.md §4 «GET form, `?q=`» | high |
| SearchOutcome.kind | sad.md flow 1 branches (invalid, too many, unavailable ×2, nothing, found); §8 «page states, not errors» | high |
| SearchHit.articleId | data-model.md → `passage.article_id` | high |
| SearchHit.excerpt | data-model.md → `passage.content` (the best passage, ADR-0004); CONTEXT «Excerpt» | high |
| SearchFound.language / fallback | data-model.md → `passage.language`; spec AC-05 (ru under a notice on the uk version) | high |
| ArticleCard.title / slug | data-model.md → `article.title`, `article.slug` | high |
| ArticleCard.issue.key / label | issue-create data-model `issue.year`, `number_low/high` → `formatIssueKey` / `formatIssueLabel` | high |
| ArticleCard.language / coverVersion | issue-create data-model → `issue_variant.language`, `issue_variant.cover_version`; Cover address by `coverPath` (cover-archive) | high |
| ArticlePageResult.kind | sad.md flow 3 branches (not found, moved, page); ADR-0006 register rule | high |
| ArticleView.body / Block | data-model.md → `article.body` jsonb blocks `{kind: paragraph \| subheading, text}` | high |
| ArticleView.seoTitle / seoDescription | data-model.md → `article.seo_title` (1–70), `article.seo_description` (1–160) | high |
| ArticleView.more | spec AC-08 (every other article in paper order from the next one, wrapping); sad.md flow 4 («show all» without a new request) | high |
| ArticleView.similar | spec AC-08 (≤ 5, most shared tags, then newer issue); data-model `article_tag`, `tag` | high |
| ArticleView.subscribeUrl / orderPhone | sad.md §7 `SUBSCRIPTION_URL`, `ORDER_PHONE` (`getEnv()`); spec §8 | high |
| PreviewView.version | data-model.md → `variant_preview.version` | high |
| PreviewArticle.ref | derived — a stable id of an article inside `variant_preview.document` (shape owned by `ingest/domain`, data-model.md) | medium |
| PreviewArticle.title / beginning / length | spec AC-10 «title, the beginning of its text and its length»; `length` in characters | high |
| PreviewArticle.tags | spec AC-13b (rubric label as first tag); data-model `tag.name` (first spelling) | high |
| PreviewArticle.fragment / excluded | ADR-0003 «marks obvious non-articles as fragments»; spec AC-11 «excludes a fragment» | medium |
| PreviewArticle.match (+ textChanged, addressChanged) | spec AC-15 (match, «marks every matched article whose text differs»); sad.md flow 7 («changed text and a changed address») | high |
| PreviewView.removed | spec AC-15 «old articles with no match are removed»; sad.md flow 7 | high |
| PreviewArticle.problems | spec AC-13 (no tag), AC-20 (seo fields) — shown before publishing | medium |
| PreviewArticleView.seoTitle / seoDescription | data-model.md → `article.seo_title` / `seo_description` limits; spec AC-19 prefill | high |
| PreviewArticleView.matchOptions | sad.md flow 7 «picks another earlier article, or none»; data-model `article.id`, `title`, `position` | high |
| Correction.op | spec AC-11 (join, split at a paragraph, edit title, edit text, exclude), AC-13b (tags), AC-19 (seo), AC-15 (match); sad.md flow 6, flow 7 | high |
| CorrectionError (seo length, issue-number tag) | spec AC-20; sad.md flow 6 («the issue number is refused as a tag», «the rest of the correction saved») | high |
| CorrectResult conflict `preview_changed` / `match_taken` + `heldBy` | sad.md flow 6 stale branch (data-model `version` check); flow 7 «names the article that already holds the match» | high |
| suggestTags result | data-model.md → `tag.name` where `tag.language` = the variant's and at least one `article_tag` uses it | high |
| PublishCheck counts (articles, replaces, removed, addressesChanged) | sad.md flow 7 confirmation «78 replaced, N removed, M addresses change»; spec AC-15 | high |
| PublishResult.published / issueKey | spec AC-14 «how many articles were published»; sad.md flow 2 «list of Issues at the Issue» | high |
| PublishResult conflict `preview_changed` | **sequence gap OQ-1** — no flow 2 branch; contract reuses flow 6's stale branch | low |

No field without an origin. One `low` row (OQ-1).

## B. Drift findings (4-point checklist)

1. **Endpoint ↔ data-model** *(core)* — ✓. `uploadVariantFile` reads `issue_variant` by PK, counts the variant's `article` rows, and upserts `variant_preview`. Across §C every new table is read or written by some surface: `article`, `tag`, `article_tag`, `article_address` (article page, cards, publish), `passage` and `search_month` (search, publish), `variant_preview` (preview pages, corrections, publish). `article.position` and `passage.embedding` / `passage.model` are internal by design; `position` surfaces only in `matchOptions`.
2. **Error code ↔ repo error definition** *(core)* — ✓. `validation_error`, `unauthorized`, `not_found`, `conflict` and `internal_error` all exist in `src/shared/errors`; `AppError.details` and the `ConflictError` class landed with issue-create, so nothing is added to the registry. «Too many searches» and «temporarily unavailable» are page states (sad.md §8), not error codes.
3. **Validation ↔ constraint** *(core)* — ✓. File ≤ 10 MB = spec AC-12; `Language` = domain `LANGUAGES` (`uk` \| `ru`); `version` and `variantId` are `uuid` = data-model; seo title 1–70 and description 1–160 = data-model notes + spec AC-20 (checked in `ingest/domain`, the database has no `CHECK`); question 1–200 characters with some text = spec AC-02 (`search/domain`); slug ≤ 60 at a whole word = spec AC-18 / ADR-0006 (`issues/domain`). No conflict between sources.
4. **OpenAPI ↔ sequence** *(supporting)* — ✓ with one gap and two notes.
   - Flow 5 → `uploadVariantFile`: session ended or a direct request → 401; Issue or variant missing → 404; over 10 MB, not a .docx (older format named), unreadable, no titles → 400 with `details.file.reason`; readable file → 200. Flow 5's «this session already has a preview» branch is the upload page's read (§C), not the route. Flow 7's matching runs inside the same 200 path (`replaces`).
   - Flows 1, 3, 4, 6, 7 and 8 map branch by branch to §C (see each type's comments).
   - **Gap OQ-1 (sequence).** Flow 2 reads «this session's preview of the variant» but has no branch for a preview that is **gone or changed** since the confirmation step opened — a double click on «publish» (the first publish deletes the preview), another tab that re-uploaded or corrected, or a session that ended and was signed in again. The contract needs an answer, so `publishVariant` takes the `version` the confirmation page was opened on and answers `conflict` / `preview_changed`, the same as flow 6's stale branch (the page reopens the current preview, or the upload page if there is none). Parked as an open question for `sequences` (see Resolution).
   - **Note N-1.** The body cap is a single limit here: a declared body over 10 MB (plus multipart overhead) is refused as `file_too_large` before it is read; nginx answers an even larger body with its own 413 first (sad.md §7). The exact byte constant is a `tasks` choice.
   - **Note N-2.** The upload route checks that the variant exists before it reads the file, so AC-17 costs no parse; a variant deleted while its file is being read surfaces as the same 404 (the preview's FK to `issue_variant` fails).

### Back-feed coverage

| AC | Operation / response |
|---|---|
| AC-01 | search page `found` + `cardsFor` (§C) |
| AC-02 | search page `invalid_question` (§C) |
| AC-03 | search page `unavailable` (§C) |
| AC-03b | search page `too_many` (§C); `no-store`, path-only logs |
| AC-04 | search page `nothing` (§C) |
| AC-05 | `SearchFound.fallback` + ru cards linking to `/ru/archive/…` (§C) |
| AC-06 | article page `page` (§C) |
| AC-07 | article page `not_found` → 404 page (§C) |
| AC-08, AC-09 | `ArticleView.more`, `ArticleView.similar` (§C) |
| AC-10 | `uploadVariantFile` 200; upload/preview page (§C) |
| AC-11 | `correctPreview` ops `join_previous`, `split`, `edit_title`, `edit_text`, `exclude` (§C) |
| AC-12 | `uploadVariantFile` 400 `details.file.reason` |
| AC-13 | `PublishCheck.blocked`, `publishVariant` `validation_error` `untagged` (§C) |
| AC-13b | `correctPreview` `set_tags`, `suggestTags`, `CorrectionError` `issue_number` (§C) |
| AC-14 | `publishVariant` `ok` / `internal_error` (preview kept) (§C) |
| AC-15 | `PreviewSummary.replaces`; `PreviewArticle.match`, `PreviewView.removed`, `set_match`, `PublishCheck` counts (§C) |
| AC-15b | article page `moved` → 308 / `not_found`; register writes at publish (§C) |
| AC-16 | 401 on the route; `SessionEnded` from every action; `requireAdminPage` on every Admin page (§C) |
| AC-17 | `uploadVariantFile` 404; upload page without a variant (§C) |
| AC-18 | article page address, canonical, indexable; search page `noindex` (§C) |
| AC-19 | `PreviewArticleView` prefilled seo fields; article page metadata + Cover image (§C) |
| AC-20 | `CorrectionError` seo length; `PublishCheck.blocked.seo` (§C) |

| User story | Operations |
|---|---|
| US-01, US-02, US-03 | search page (§C) |
| US-04, US-05, US-09 | article page, «page not found» (§C) |
| US-06 | `uploadVariantFile`; preview pages, `correctPreview` (§C) |
| US-07 | `correctPreview` `set_tags`, `suggestTags`, `publishVariant` (§C) |
| US-08 | `uploadVariantFile` (`replaces`); `set_match`, `PublishCheck`, `publishVariant` (§C) |
| US-10 | `correctPreview` `set_seo`; article page metadata (§C) |

Every AC maps to at least one operation or page outcome; every operation maps to a user story and an AC. Every §6 `alt` branch of flows 1–8 has a response or a result variant. One sequence gap (OQ-1); no missing AC.

## C. Non-HTTP surfaces of this feature (for `screens`, `tasks`)

Not part of `openapi.yaml`. Types are TypeScript in the repo's style (camelCase in code; the route's JSON stays snake_case). `Language` = `'uk' | 'ru'`, `SessionEnded` = `'session_ended'` from `src/app/admin/_lib/session-ended.ts`.

```ts
type Block = { kind: 'paragraph' | 'subheading'; text: string };   // article.body (data-model), rendered as React text
type IssueRef = { key: string; label: string };                     // formatIssueKey / formatIssueLabel: «2026-11», «№11, 2026»
```

### Public pages

**Search — `GET /search?q=…` (uk) and `GET /ru/search?q=…` (ru)** (US-01–03, AC-01–05; sad.md flow 1, ADR-0004, ADR-0005). A server-rendered page; every outcome is a state of it with status 200. Headers `Cache-Control: no-store`; `robots: noindex`; the page title never repeats the question; no `q` → the empty search page, no search. The search language is the page's locale, never guessed from the question. Use case `searchArticles` from `@/modules/search/server`:

```ts
type SearchInput = { language: Language; question: string; addressKey: string };   // addressKey from auth (IPv4 / IPv6 /64)
type SearchOutcome =
  | { kind: 'invalid_question' }   // AC-02: empty, only spaces/punctuation, or over 200 characters; the field keeps q
  | { kind: 'too_many' }           // AC-03b: 20 searches in the last minute from this address; no paid call
  | { kind: 'unavailable' }        // AC-03: monthly limit reached, or the provider failed or timed out; archive link
  | { kind: 'nothing' }            // AC-04: nothing over the bar (on uk: in uk and in ru); archive link + Subscribe call
  | SearchFound;
type SearchFound = {
  kind: 'found';
  language: Language;              // the variant language of the hits
  fallback: boolean;               // true: uk page, no uk hit, these are ru (AC-05 notice)
  hits: SearchHit[];               // 1 … 10, closest first
};
type SearchHit = { articleId: string; excerpt: string };   // passage.article_id, passage.content (the best passage)
```

Cards come from `cardsFor(articleIds)` in `@/modules/issues/server`, in the given order, Published variants only:

```ts
type ArticleCard = {
  articleId: string;
  title: string;                   // article.title
  language: Language;              // issue_variant.language — a ru card links to /ru/archive/<key>/<slug> (AC-05)
  slug: string;                    // article.slug (current)
  issue: IssueRef;
  coverVersion: string;            // issue_variant.cover_version → coverPath(language, key, 'thumb')
};
```

One Subscribe call on the `found` and `nothing` states (AC-01, AC-04), not on each card.

**Article — `GET /archive/{key}/{slug}` (uk variant) and `GET /ru/archive/{key}/{slug}` (ru variant)** (US-04, US-05, US-09, AC-05–09, AC-15b, AC-18, AC-19; sad.md flows 3, 4, 8; ADR-0006). `getArticlePage` from `@/modules/issues/server`:

```ts
type ArticlePageInput = { language: Language; key: string; slug: string };   // language = the page's locale
type ArticlePageResult =
  | { kind: 'not_found' }                 // malformed key/slug, no Published variant, unknown slug, removed article → notFound() → 404
  | { kind: 'moved'; slug: string }       // an older address of a live article → permanentRedirect() → 308 to the current slug
  | { kind: 'page'; article: ArticleView };
type ArticleView = {
  title: string;                          // article.title
  body: Block[];                          // article.body
  seoTitle: string;                       // article.seo_title (1–70) → <title>, og:title
  seoDescription: string;                 // article.seo_description (1–160) → description, og:description
  issue: IssueRef;                        // shown as text, not a link (spec §1 decision 2026-12-04)
  coverVersion: string;                   // full Cover via coverPath → og:image (AC-19)
  more: ArticleLink[];                    // every other article of the variant, from the next one, wrapping (AC-08);
                                          //   the page shows the first 10 and «show all» expands in place, no new request
  similar: ArticleLink[];                 // ≤ 5 articles of other Published variants of the same language sharing a tag,
                                          //   most shared tags first, then newer issue (AC-08, AC-09); never the article itself
};
type ArticleLink = { title: string; slug: string; issue: IssueRef };
```

Metadata: canonical = the article's one address; indexable; no other-language counterpart (AC-18, cover-archive AC-11). An empty list is not shown (AC-08). The Subscribe call reads `SUBSCRIPTION_URL` (empty → the site's «Subscription» page); the phone offer reads `ORDER_PHONE` (empty → not shown) — both through `getEnv()` (sad.md §7). Not cached as a page (sad.md §8).

**«Page not found»** — `src/app/[locale]/not-found.tsx`, status 404, `noindex`, offers search and the archive in the site's language (AC-07).

### Admin pages (each calls `requireAdminPage` first; Ukrainian only; strings in `src/app/admin/_lib/strings.ts`)

| Page | Address | Reads |
|---|---|---|
| SCR-08 upload / SCR-09 preview | `/admin/issues/{key}/{lang}/articles` | the variant by key and language (none → «create the Issue and its variant with a Cover first», AC-17); this session's preview → `PreviewView`, or the upload form (with the replace warning and the published count when the variant is Published, AC-15) |
| SCR-10 preview article | `/admin/issues/{key}/{lang}/articles/{ref}` | `PreviewArticleView`; unknown `ref` → back to SCR-09 |
| SCR-11 confirmation | `/admin/issues/{key}/{lang}/articles/publish` | `PublishCheck` |

The upload form sends the file to `uploadVariantFile` (openapi) through `AdminForm`, shows that the file is being read, and on 200 goes to SCR-09.

```ts
type PreviewView = {
  variantId: string;
  version: string;                        // variant_preview.version — sent back with every correction and with publish
  issue: IssueRef;
  language: Language;
  replaces: number | null;                // published articles that publishing will replace (AC-15); null on a first upload
  articles: PreviewArticle[];             // paper order, excluded fragments included (marked)
  removed: Array<{ articleId: string; title: string }>;   // replacement only: published articles with no match (AC-15)
};
type PreviewArticle = {
  ref: string;                            // stable id of the article inside the preview document (ingest/domain)
  title: string;
  beginning: string;                      // the start of the text (AC-10)
  length: number;                         // characters of text (AC-10)
  tags: string[];                         // rubric label first when found (AC-13b), in their first saved spelling
  fragment: boolean;                      // proposed as a non-article, e.g. cover teaser lines (ADR-0003)
  excluded: boolean;                      // not published (AC-11)
  match: PreviewMatch | null;             // replacement only (AC-15)
  problems: Array<'no_tag' | 'seo_title' | 'seo_description'>;   // what still blocks publishing (AC-13, AC-20)
};
type PreviewMatch = {
  articleId: string;                      // the earlier, published article.id it replaces (keeps tags and seo fields)
  title: string;                          // that article's title
  textChanged: boolean;                   // re-check personal details (AC-15, AC-11)
  addressChanged: boolean;                // the title, and so the slug, changes; the old address will redirect
};
type PreviewArticleView = {
  variantId: string; version: string; issue: IssueRef; language: Language;
  ref: string;
  title: string;
  body: Block[];
  excluded: boolean;
  tags: string[];
  seoTitle: string;                       // prefilled within 70, cut at a whole word, paper name dropped first (AC-19)
  seoDescription: string;                 // prefilled from the first sentences within 160 (AC-19)
  match: PreviewMatch | null;
  matchOptions: Array<{ articleId: string; title: string; position: number; heldByRef: string | null }> | null;
                                          // replacement only: the variant's published articles in paper order (flow 7)
};
type PublishCheck =                       // SCR-11; runs the publish rules first (flow 7 → flow 2)
  | { kind: 'no_preview' }                // → upload page
  | { kind: 'blocked'; untagged: PreviewRef[]; seo: SeoFieldError[] }          // AC-13, AC-20 → back to SCR-09
  | { kind: 'ready'; version: string; articles: number; replaces: null }        // first publish
  | { kind: 'ready'; version: string; articles: number; replaces: number; removed: number; addressesChanged: number };
                                          // «78 published articles will be replaced, N removed, M addresses change» (AC-15)
type PreviewRef = { ref: string; title: string };
type SeoFieldError = { ref: string; title: string; field: 'seo_title' | 'seo_description'; rule: 'length' };
                                          // must be 1–70 (title) or 1–160 (description) characters (AC-20)
```

### Admin server actions (`@/modules/ingest/server`; each returns through `adminAction()` first)

```ts
// Corrections — applied at once, no separate «save» (sad.md §4); one op per call.
type Correction =
  | { op: 'join_previous'; ref: string }                          // AC-11
  | { op: 'split'; ref: string; atBlock: number }                 // AC-11: the block that starts the new article
  | { op: 'exclude'; ref: string; excluded: boolean }             // AC-11 (false puts it back)
  | { op: 'edit_title'; ref: string; title: string }              // AC-11
  | { op: 'edit_text'; ref: string; body: Block[] }               // AC-11, e.g. drop a street address
  | { op: 'set_tags'; ref: string; tags: string[] }               // AC-13b
  | { op: 'set_seo'; ref: string; seoTitle: string; seoDescription: string }   // AC-19, AC-20
  | { op: 'set_match'; ref: string; articleId: string | null };   // AC-15, flow 7
correctPreview(variantId: string, version: string, correction: Correction): Promise<CorrectResult | SessionEnded>;
type CorrectResult =
  | { ok: true; version: string }
  | { ok: false; code: 'validation_error'; version: string | null; errors: CorrectionError[] }
                                          // version non-null: the rest of the correction was saved (flow 6)
  | { ok: false; code: 'conflict'; reason: 'preview_changed' }    // stale version, or no preview of this session (flow 6)
  | { ok: false; code: 'conflict'; reason: 'match_taken'; heldBy: PreviewRef }   // one earlier article per new one (flow 7)
  | { ok: false; code: 'not_found' };                             // the variant was deleted meanwhile → list of Issues
type CorrectionError =
  | SeoFieldError                                                 // AC-20
  | { ref: string; title: string; field: 'tags'; rule: 'issue_number'; tag: string };   // AC-13b: never a tag

// Tag suggestions — the variant's language only, tags at least one article uses, matched by key (case and spaces ignored).
suggestTags(variantId: string, text: string): Promise<string[] | SessionEnded>;   // tag.name, first saved spelling; a short list

// Publish — from SCR-11 after the Admin confirms.
publishVariant(variantId: string, version: string): Promise<PublishResult | SessionEnded>;
type PublishResult =
  | { ok: true; published: number; issueKey: string }            // AC-14 → list of Issues at the Issue, «N articles published»
  | { ok: false; code: 'validation_error'; untagged: PreviewRef[]; seo: SeoFieldError[] }   // AC-13, AC-20 (flow 2)
  | { ok: false; code: 'conflict'; reason: 'preview_changed' }    // OQ-1: preview gone or changed since SCR-11 opened
  | { ok: false; code: 'not_found' }                              // the variant no longer exists (flow 2), nothing published
  | { ok: false; code: 'internal_error' };                        // provider or commit failed; nothing public changed,
                                                                  //   the preview is kept to retry (AC-14)
```

### Findings for `implement`

- **F-1 (accepted).** `variant_preview.session_id` needs the Admin session's id, but `checkSession` returns only `{ signedInAt, expiresAt }` (`src/modules/auth/application/check-session.ts`) and `AdminSession` in `guard.ts` mirrors it. Add `id` (the `admin_session.id`, already on `StoredSession`) to the valid result and to `AdminSession`. This is additive: current callers ignore it.

## Resolution

All three core points ✓. One supporting gap, parked:

| # | Open question | Interim answer in the contract | Owner | Due |
|---|---|---|---|---|
| OQ-1 | sad.md flow 2 has no branch for «this session's preview is gone or changed since the confirmation step opened» (double click on publish, another tab, a re-signed-in session). Add an `alt` to flow 2. | `publishVariant` carries `version`; mismatch or no preview → `conflict` / `preview_changed`, the page reopens the current preview (as flow 6) | `sequences` | before the contract is finalized (`/sdd:tasks article-search`) |

Two notes (N-1, N-2) and one accepted finding (F-1) for `implement`.

Lint: `spectral lint` / `npx @redocly/cli lint` is not wired in the repo. The file was checked by parsing it and resolving every `$ref` (14, none missing).
