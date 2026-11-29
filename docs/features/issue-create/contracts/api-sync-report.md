---
updated_at: "2026-11-29"
contract: openapi.yaml
contract_form: openapi   # internal Admin routes; sad.md target_surfaces [web-frontend] — see «Interface kind»
---

# API sync report — issue-create

> Contract: [openapi.yaml](openapi.yaml) · Sources: [data-model.md](../data-model.md), [sad.md](../sad.md) §4/§5/§6/§8, [spec.md](../spec.md) §4/§5/§6.1, ADRs [0003](../adr/0003-process-covers-in-process-with-sharp-one-at-a-time.md), [0004](../adr/0004-deliver-covers-as-1600-and-560-pixel-webp-copies.md), [0005](../adr/0005-receive-cover-uploads-in-route-handlers-that-check-the-session-first.md), [0006](../adr/0006-serialize-delete-and-publish-by-locking-the-variant-row.md), [`src/shared/errors/index.ts`](../../../../src/shared/errors/index.ts), [`src/app/admin/_lib/guard.ts`](../../../../src/app/admin/_lib/guard.ts).

**Interface kind.** Read from `sad.md` frontmatter `target_surfaces: [web-frontend]` (not re-derived). A `web-frontend` surface normally authors no contract. This feature still has four HTTP route handlers: three upload routes (ADR-0005) and the Admin Cover route. sad.md §5 leaves their paths to `api` («upload route handlers … paths per `api`»), and their multipart bodies and typed refusals are the seam between the client forms and the server. They are written down as an **internal** contract, called only by the site's own Admin pages. The list of Issues (a server-rendered page) and delete (a server action, ADR-0005) are not HTTP; their shapes are in §C. There is no async flow, so there is no `events.md`.

**Deviations from the skill defaults** (by repo convention, recorded here):

| Default | Used here | Source |
|---|---|---|
| Envelope `{code, message, details?}` | `{ error: { code, message, details? } }` | CLAUDE.md Errors; `ErrorEnvelope` in `src/shared/errors` |
| `code` = `module.error_name` | flat codes `validation_error`, `unauthorized`, `not_found`, `conflict`, `internal_error`; the reason goes in `details.reason` | `src/shared/errors` (the repo's error registry); sad.md §2 `ConflictError` |
| BearerAuth | cookie `zsj_admin` + same-origin check | admin-login ADR-0001, ADR-0002; `requireAdminAction` / `refuseRoute` |
| `/api/v1/…` versioning | `/admin/api/…`, `/admin/covers/…` | one app, no outside consumer; the `/admin/api/` prefix lets nginx allow 21 MB in one `location` (sad.md §7) |
| Cursor pagination | none | no list endpoint (the list is a page, §C) |
| `Idempotency-Key` on retriable writes | none | no async actor; a repeated send loses at the database's unique keys and gets 409 (AC-04, data-model.md) |

## A. Field origins

| schema_path | origin | confidence |
|---|---|---|
| createIssue.year | data-model.md → `issue.year` smallint; range 2002 … next year: spec AC-02, domain `FIRST_YEAR` / `parseYear` | high |
| createIssue.number | data-model.md → `issue.number_low` / `number_high` (parsed); 1–24 and consecutive: spec AC-02, domain `MIN_NUMBER` / `MAX_NUMBER`; text form «7-8»: spec AC-02 example | high |
| createIssue.languages | data-model.md → `issue_variant.language` (`uk` \| `ru`, domain `Language`); «at least one»: spec AC-02 | high |
| createIssue.cover_uk / cover_ru | spec AC-01, AC-03; sad.md flow 1 «a Cover per language»; not stored (data-model «Not persisted») | high |
| addVariant.key (path) | domain `IssueKey` / `parseIssueKey`; sad.md flow 4 «issue key, language, picture» | high |
| addVariant.language (path) | data-model.md → `issue_variant.language` | high |
| addVariant.cover, replaceCover.cover | spec AC-03; sad.md flows 3, 4 | high |
| replaceCover.variantId, getAdminCover.variantId | data-model.md → `issue_variant.id`; sad.md flow 3 «variant id», §5 `admin/covers/[variant]/[size]` | high |
| getAdminCover.size | domain `CoverSize` (`full` \| `thumb`); ADR-0004 | high |
| Issue.key | derived — `formatIssueKey(year, number_low, number_high)` | high |
| Issue.year / number_low / number_high | data-model.md → `issue.*` | high |
| Variant.id / language / cover_version / published_at | data-model.md → `issue_variant.*` (`published_at` nullable → `type: [string, "null"]`) | high |
| VariantAdded.issue_key | derived — the path key echoed back for the redirect to the list | medium |
| FieldError.field / rule | spec AC-02 (each rule); sad.md §8 Upload input «all field and picture errors collected» | high |
| CoverError.reason | spec AC-03 (the five reasons); `cover_required` from AC-02 + flow 1; 36 MP → `side_too_long`: ADR-0003 | high |
| ValidationError.details.body | sad.md §4 choice 5, flow 1 «refuses a declared body over 21 MB» | high |
| ConflictError.reason `issue_exists` + holder_key | spec AC-04 «names the existing Issue»; sad.md flow 1 «held by Issue 2026-07-08»; data-model `issue_number` PK | high |
| ConflictError.reason `language_taken` + variant_id | spec AC-06 «offers to replace that variant's Cover»; sad.md flow 4; data-model `issue_variant_issue_language_uq` | high |
| getAdminCover 200 `Cache-Control: no-store` | sad.md §8 Caching, flow 5 «never cached» | high |

No `low` row. No field without an origin.

## B. Drift findings (4-point checklist)

1. **Endpoint ↔ data-model** *(core)* — ✓. `createIssue` writes `issue`, `issue_number`, `issue_variant`; `addVariant` reads `issue` (by `issue_year_number_high_uq`) and writes `issue_variant`; `replaceCover` locks and updates `issue_variant.cover_version`; `getAdminCover` reads `issue_variant` by PK. Every data-model column appears in a response, except `issue_number`, which is internal by design (it surfaces only as `holder_key`).
2. **Error code ↔ repo error definition** *(core)* — ✓ with one planned addition. `validation_error`, `unauthorized`, `not_found` and `internal_error` exist in `src/shared/errors`. `conflict` is the new `ConflictError` (409) that sad.md §2 already adds. **Finding F-1 (accepted, for `implement`):** `ErrorEnvelope` gains an optional `details` object, and `AppError` carries it; `toErrorResponse` copies it. This is additive: current callers and the admin-login envelope are unchanged.
3. **Validation ↔ constraint** *(core)* — ✓. `Language` enum = domain `Language`; year minimum 2002 = `FIRST_YEAR` (the moving upper bound stays in domain, as the DB has no `CHECK`); `Issue.number_*` 1–24 = `MIN_NUMBER` / `MAX_NUMBER`; `cover_version` and `id` are `uuid` = data-model; `IssueKey` pattern = `parseIssueKey`'s regex. The `number` request field is a looser shape (`^\d{1,2}([-–]\d{1,2})?$`) on purpose: the range and the step are reported per field as `number_format` (AC-02 «which field is wrong and its rule»), not as a schema refusal.
4. **OpenAPI ↔ sequence** *(supporting)* — ✓ with two notes.
   - Flow 1: session refused → 401; field or picture rule → 400; «held» and «taken meanwhile» → 409; inserted → 201. Flow 4: picture rule → 400; Issue gone → 404; language taken and unique violation → 409; inserted → 201. Flow 3: picture rule → 400; variant deleted meanwhile → 404; updated → 200. Flow 5 thumbnails → `getAdminCover` 200. The Cross-cutting refusals → 401 on every route.
   - **Note N-1:** the body-over-21 MB refusal is drawn as a step in flow 1 and noted in flows 3 and 4 («a body of at most 21 MB»), but none of them has a separate `alt` branch for it. The contract answers it as 400 `validation_error` with `details.body = body_too_large`. nginx refuses earlier with its own 413 (sad.md §7), so the app's answer is the second line. No sequence change needed.
   - **Note N-2:** flow 5 asks for a thumbnail by «(variant id, version)». The contract has no version parameter: the route is `no-store`, and the `<img>` address changes only when the variant changes. If `screens` wants the list to refresh a thumbnail in place after a replacement, a `?v=<cover_version>` cache-buster can be added without changing the contract's meaning.

### Back-feed coverage

| AC | Operation / response |
|---|---|
| AC-01 | `createIssue` 201 |
| AC-02 | `createIssue` 400 `details.fields`; the client keeps the form and pictures |
| AC-03 | 400 `details.covers` on `createIssue`, `addVariant`, `replaceCover` |
| AC-04 | `createIssue` 409 `issue_exists` + `holder_key` |
| AC-05 | `addVariant` 201 |
| AC-06 | `addVariant` 409 `language_taken` + `variant_id` |
| AC-07 | list page (§C) + `getAdminCover` |
| AC-08 | `replaceCover` 200 (Readers' side: cover-archive's public route) |
| AC-09, AC-10 | delete server action (§C) |
| AC-10b | article-search's publish (ADR-0006) — outside this contract |
| AC-11 | `getAdminCover` is Admin-only; the public route is cover-archive's |
| AC-12 | 401 on every route; the server action and the page refuse per §C |
| AC-13 | 401 → `session_ended` in AdminForm |

| User story | Operations |
|---|---|
| US-01 | `createIssue` |
| US-02 | `addVariant` |
| US-03 | list page (§C), `getAdminCover` |
| US-04 | `replaceCover` |
| US-05 | delete server action (§C) |
| US-06 | none here — cover-archive / article-search (no Admin operation) |

Every operation maps to a user story and at least one AC. Every §6 `alt` branch of flows 1, 3, 4, 5 and Cross-cutting has a response. Flows 2 and 6 are not HTTP here (a server action, and cover-archive's public routes). **No sequence gap and no missing AC.**

## C. Non-HTTP surfaces of this feature (for `screens`, `tasks`)

Not part of `openapi.yaml`. Recorded so the UI and the tasks share one shape.

**List of Issues — server-rendered page `/admin/issues?year=<yyyy>`** (US-03, AC-07, sad.md flow 5). `requireAdminPage` first. Reads `listIssues(openYear?)` from `@/modules/issues`:

```ts
type IssueList = {
  years: number[];                    // DISTINCT issue.year, newest first
  openYear: number | null;            // the address's year if it has Issues, else the newest; null when there are none
  issues: Array<{                     // the open year only, ordered by number_high DESC
    key: string; label: string;       // «2026-07-08», «№7–8, 2026»
    variants: Record<'uk' | 'ru',
      | { state: 'none' }
      | { state: 'no_articles'; variantId: string; coverVersion: string }
      | { state: 'published'; variantId: string; coverVersion: string; articleCount: number }>;
  }>;
};
```

**Delete — server action `deleteVariant(variantId, lastVariant)`** (US-05, AC-09, AC-10, AC-12; sad.md flow 2; ADR-0006). Returns through `adminAction()` first. `lastVariant` (`1` / `0`) is what the page asked — delete the whole Issue or this variant only; when it no longer holds, nothing is deleted and the page asks again. The action locks the Issue row, then the variant row (data-model.md). The result goes back through `AdminForm`:

```ts
type DeleteVariantResult =
  | { ok: true; issueDeleted: boolean }                   // issueDeleted: it was the last variant (AC-09)
  | { ok: false; code: 'conflict'; reason: 'variant_published' } // AC-10
  | { ok: false; code: 'conflict'; reason: 'issue_changed' }     // what the page asked no longer holds (review 2026-11-29 F12)
  | { ok: false; code: 'not_found' }                       // already gone, e.g. another tab
  | SessionEnded;                                          // AC-12
```

## Resolution

All three core points ✓; two supporting notes (N-1, N-2) and one accepted finding (F-1) for `implement`. Nothing parked as an open question.

Lint: `npx @redocly/cli lint docs/features/issue-create/contracts/openapi.yaml` (or `spectral lint`) is not wired in the repo. The file was checked by parsing it and resolving every `$ref` (48, none missing).
