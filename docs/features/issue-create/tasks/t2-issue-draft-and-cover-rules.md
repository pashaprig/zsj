---
id: T2
title: "Add the Issue draft rules and the Cover input and output rules to issues/domain"
layer: "domain"
deps: []
blocks: ["T4", "T8", "T9"]
acs: ["AC-02", "AC-03"]
files_hint: ["src/modules/issues/domain/issue-draft.ts", "src/modules/issues/domain/issue-draft.test.ts", "src/modules/issues/domain/cover-rules.ts", "src/modules/issues/domain/cover-rules.test.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "S"     # measured: 40 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T2 — Add the Issue draft rules and the Cover input and output rules to issues/domain

## Place in the sequence

- **Blocked by:** — · **Blocks:** T4 — Process Covers with sharp one at a time: header check by content, then…, T8 — Add the createIssue use case: collect every field and picture error, p…, T9 — Add the addVariant and replaceCover use cases with the files-then-data… · **Wave:** 1 — no prerequisites, starts at once.
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** to enter an Issue's year and its number within the year and add one or both of its Language variants, each with its Cover
> **So that** I can then upload the articles of those variants
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task gives the create, add and replace flows one pure judge of «is this year, number, language set and picture acceptable», with the rule codes the contract reports.

## Inlined context

> Pure rules go to `issues/domain`: the Issue draft (year 2002 to next year, one number 1–24 or two consecutive ones, at least one language), the Cover rules (accepted formats, 10 MB, longer side 600–6 000 pixels, output sizes and byte caps), the per-language state shown in the list, and the delete rule. Use cases in `issues/application` receive ports — the Issue store (transactions with row locks), the Cover processor, the Cover store, the article counts and a clock. `issues/infra` holds the Drizzle schema and repositories, the `sharp` processor behind a one-at-a-time queue, and the disk Cover store, which also implements cover-archive's `CoverFiles`. Thin adapters in `src/app/admin/` call only `@/modules/issues` and `@/modules/auth` through the Admin guard.
>
> — `sad.md §5, Building block view, intro, verbatim` · full text: [sad.md](../sad.md)

> rule: year_required, year_range (2002 to next calendar year); number_required, number_format (a whole number 1–24, or two consecutive numbers within 1–24, «7-8»); language_required (no Language variant chosen)
> reason: cover_required (a chosen language without a picture); unsupported_type (not JPEG, PNG or WebP by content — the file name is ignored); unreadable; file_too_large (> 10 MB); side_too_short (longer side < 600 px); side_too_long (longer side > 6 000 px or over 36 megapixels) — AC-03, ADR-0003
>
> — `contracts/openapi.yaml, schemas FieldError.rule + CoverError.reason descriptions, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

> `number`: «11» or «7-8» (an en dash is accepted). Parsed into issue.number_low / number_high: 1–24, a double issue's numbers consecutive — the range and the step are domain rules reported as number_format
>
> — `contracts/openapi.yaml, IssueCreate.number description, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

> **Chosen:** Option 1. The full Cover is at most 1 600 pixels on its longer side (≈ 1 140 wide — sharp across a phone at 3×) and the thumbnail at most 560 (≈ 400 wide — sharp in a 2× tile). Both are WebP — about a quarter to a third smaller than JPEG at the same look and supported by every current browser — in sRGB with no metadata; a picture smaller than a target is never enlarged. If a copy exceeds its byte cap, it is re-encoded at a lower quality, step by step, until it fits; the thumbnail is made from the full copy.
>
> — `adr/0004, Decision outcome, abridged` · full text: [ADR-0004](../adr/0004-deliver-covers-as-1600-and-560-pixel-webp-copies.md)

**Reuse:** `FIRST_YEAR`, `parseYear`, `IssueKey` and the `MIN_NUMBER` / `MAX_NUMBER` bounds already live in `src/modules/issues/domain/issue-key.ts`, `LANGUAGES` / `isLanguage` in `domain/language.ts` (cover-archive T1, done) — build on them, do not redeclare. — `contracts/api-sync-report.md §B item 3, abridged` · full text: [api-sync-report.md](../contracts/api-sync-report.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-02 (US-01) — error (identity fields)

> **Given** the Admin is creating an Issue
> **When** the year is missing or outside 2002 (the paper's first year) to the next calendar year, the number is missing or is neither a whole number from 1 to 24 nor a double issue of two consecutive numbers within 1 to 24 (e.g. «7–8»), or no Language variant is chosen
> **Then** nothing is created; the site shows the Admin which field is wrong and its rule, and keeps everything the Admin entered, including the Cover pictures already chosen — the Admin does not choose them again, and the site keeps none of them until the Issue is created. Readers see an Issue as its number and year («№11, 2026», «№7–8, 2026»); the site has no month field
>
> — `spec.md §5, AC-02, verbatim` · full text: [spec.md](../spec.md)

### AC-03 (US-01, US-02, US-04) — error (Cover file)

> **Given** the Admin is creating an Issue, adding a Language variant, or replacing a Cover
> **When** the chosen Cover is not a JPEG, PNG or WebP picture (judged by what the file contains, not by its name; a JPEG in print colours, CMYK, is accepted), cannot be read, is larger than 10 MB, or its longer side is shorter than 600 or longer than 6 000 pixels
> **Then** the site rejects it and tells the Admin which of these is the reason; nothing is created or changed, and on a replacement the current Cover stays; the rest of the form, and any other Cover picture that meets AC-03, stays as the Admin entered or chose it
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `parseIssueDraft({ year, number, languages }, today)` → `{ ok: true, draft: { year, numberLow, numberHigh, languages } }` or `{ ok: false, fields: { field, rule }[] }` collecting **every** wrong field — `domain/issue-draft.ts`
- [ ] `heldNumbers(draft)` → `[low]` or `[low, high]` — `domain/issue-draft.ts`
- [ ] `checkCoverHeader({ format, bytes, width, height } | 'unreadable')` → `null` or a reason code; constants `COVER_MAX_BYTES` (10 MB), `COVER_MIN_SIDE` 600, `COVER_MAX_SIDE` 6 000, `COVER_MAX_PIXELS` 36 000 000 — `domain/cover-rules.ts`
- [ ] `COVER_OUTPUT = { full: { maxSide: 1600, maxBytes: 300 KB }, thumb: { maxSide: 560, maxBytes: 60 KB } }` — `domain/cover-rules.ts`
- [ ] Table-driven unit tests for both files, incl. the edge rows below

## Edge cases

| Case | Behaviour |
|---|---|
| year = next calendar year / year = 2001 / year + 2 | accepted / `year_range` / `year_range` |
| number «7–8» (en dash), «7-8», « 11 » | accepted (trimmed); low 7, high 8 |
| number «8-7», «7-9», «24-25», «0», «25», «abc» | `number_format` |
| year and number both wrong, no language | all three field errors returned together |
| longer side exactly 600 or 6 000; file exactly 10 MB | accepted (limits are inclusive) |
| 6 001 × 100 px, or 5 000 × 8 000 (40 MP) | `side_too_long` |
| format `jpeg` with CMYK colour space | accepted — colour space is not a rule here |
| format `svg`, `gif`, `pdf` or unknown | `unsupported_type` |

## Definition of Done

**Task DoD:** Unit tests show parseIssueDraft returns every wrong field with its rule code and checkCoverHeader returns the AC-03 reason for each rejected picture header.

- [ ] `issue-draft.test.ts` and `cover-rules.test.ts` pass
- [ ] no I/O, no `next/*`, no Drizzle import in `domain/` (ADR-0004)
- [ ] lint + typecheck clean
