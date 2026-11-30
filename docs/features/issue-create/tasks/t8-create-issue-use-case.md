---
id: T8
title: "Add the createIssue use case: collect every field and picture error, pre-check held numbers, process Covers, insert in one transaction"
layer: "app"
deps: ["T2", "T3"]
blocks: ["T12"]
acs: ["AC-01", "AC-02", "AC-03", "AC-04"]
files_hint: ["src/modules/issues/application/create-issue.ts", "src/modules/issues/application/create-issue.test.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"     # measured: 53 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T8 — Add the createIssue use case: collect every field and picture error, pre-check held numbers, process Covers, insert in one transaction

## Place in the sequence

- **Blocked by:** T2 — Add the Issue draft rules and the Cover input and output rules to issu…, T3 — Add ConflictError with details to the shared errors and define the Adm… · **Blocks:** T12 — Wire the Admin use cases and the publish lock helper into the issues p… · **Wave:** 2 — after its last prerequisite (T2, T3).
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** to enter an Issue's year and its number within the year and add one or both of its Language variants, each with its Cover
> **So that** I can then upload the articles of those variants
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task is the whole create flow behind the route: validation, conflict, processing, the files-then-database write order.

## Inlined context

> Order of checks: Admin session and same origin (before the body is read) → declared body length ≤ 21 MB → every field and every picture header, all errors collected → «is any of these numbers already held this year» → Covers processed one at a time → one transaction inserting the Issue, its held numbers and its variants. A unique violation in that transaction (a double send, a resend after a slow answer, a second tab) is answered as the same 409, and the Cover copies just written are removed. No Idempotency-Key: the database's unique keys make a repeated send harmless (AC-04).
>
> — `contracts/openapi.yaml, createIssue description, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

> | Upload input | The declared body length is checked (≤ 21 MB) before reading; the picture type is judged by its content, the file name is ignored; limits 10 MB, longer side 600–6 000 px, 36 megapixels; all field and picture errors are collected and returned together; nothing is written before every check passes | here, ADR-0003, ADR-0005 |
>
> — `sad.md §8, Crosscutting concepts, Upload input row, verbatim` · full text: [sad.md](../sad.md)

> Issues->>Issues: processes each Cover in the one-at-a-time queue (upright, sRGB, no metadata, WebP 1600 and 560)
> Issues->>Disk: writes the copies under new variant ids and versions
> Issues->>DB: one transaction - inserts the Issue, its held numbers and its variants with their Cover versions
> alt a number was taken meanwhile, e.g. by a double send
>     Issues->>Disk: removes the copies just written
>     Issues-->>UI: conflict, held by that Issue
>
> — `sad.md §6, Critical flow 1, «free» branch, abridged` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

- Use case behind `POST /admin/api/issues` → `201 IssueCreated { issue: { key, year, number_low, number_high, variants[] } }` · `400 validation_error { details: { fields[], covers[] } }` · `409 conflict { reason: issue_exists, holder_key }`.

— `contracts/openapi.yaml, operationId createIssue, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

## Acceptance criteria

### AC-01 (US-01) — happy path

> **Given** the Admin is signed in and no Issue №11 of 2026 exists
> **When** the Admin creates Issue №11 of 2026 with its Russian Language variant and a Cover that meets AC-03
> **Then** the Admin sees Issue №11 of 2026 in the list of Issues with its Russian variant, its Cover and the state «no articles yet», and can go straight from there to uploading that variant's articles (article-search AC-10); Readers see nothing of it (AC-11)
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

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

### AC-04 (US-01) — domain invariant (one Issue per year and number)

> **Given** Issue №11 of 2026 already exists
> **When** the Admin creates Issue №11 of 2026 again — including by sending the same form twice in a row or resending it after a slow response
> **Then** exactly one Issue №11 of 2026 exists; the site tells the Admin that this Issue already exists and offers to open it, to add its missing variant or replace a Cover there; the Cover picture chosen in the rejected form is applied nowhere — the Admin chooses it again in the existing Issue. A double issue takes both its numbers: while №7–8 of 2026 exists, neither №7 nor №8 of 2026 can be created, and the other way round — the site names the existing Issue that already holds the number
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `createIssue(deps, { year, number, languages, covers: Partial<Record<Language, Uint8Array>> })` — `application/create-issue.ts`
- [ ] `parseIssueDraft` + for each chosen language: missing picture → `cover_required`, else `processor.readHeader` + `checkCoverHeader`; any error → `ValidationError` with `details: { fields, covers }`, nothing written
- [ ] `store.findHolder` → `ConflictError('issue_exists', holder_key)` before any processing
- [ ] Per language: `newId()` variant id + version, `processor.process`, `coverStore.write`; then `store.createIssue`
- [ ] On `ConflictError` from the insert: `coverStore.removeVariant` for each new id, rethrow; on any other failure also remove, rethrow
- [ ] Unit tests with the T3 fakes — `application/create-issue.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| a picture provided for a language that is not chosen | ignored, never processed or stored |
| one good and one bad picture | 400 lists only the bad one; nothing written |
| double issue №7–8 while №8 exists | `issue_exists`, `holder_key` = №8's key, no processing |
| processing throws on the second Cover | first Cover's copies removed; error rethrown |
| valid create | variants returned with `published_at: null` |

## Definition of Done

**Task DoD:** Unit tests with the in-memory fakes show createIssue returns all field and picture errors together and writes nothing, answers a held number with issue_exists and the holder key without processing, and on a lost race removes the copies it wrote.

- [ ] `create-issue.test.ts` passes, covering every AC above
- [ ] no file is written when validation or the pre-check fails
- [ ] lint + typecheck clean
