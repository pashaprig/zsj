---
id: T9
title: "Add the addVariant and replaceCover use cases with the files-then-database order and cleanup on refusal"
layer: "app"
deps: ["T2", "T3"]
blocks: ["T12"]
acs: ["AC-03", "AC-05", "AC-06", "AC-08"]
files_hint: ["src/modules/issues/application/add-variant.ts", "src/modules/issues/application/add-variant.test.ts", "src/modules/issues/application/replace-cover.ts", "src/modules/issues/application/replace-cover.test.ts"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"     # measured: 56 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T9 — Add the addVariant and replaceCover use cases with the files-then-database order and cleanup on refusal

## Place in the sequence

- **Blocked by:** T2 — Add the Issue draft rules and the Cover input and output rules to issu…, T3 — Add ConflictError with details to the shared errors and define the Adm… · **Blocks:** T12 — Wire the Admin use cases and the publish lock helper into the issues p… · **Wave:** 2 — after its last prerequisite (T2, T3).
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** to add a Language variant with its Cover to an Issue that already has the other one
> **So that** I can start with the language whose files are ready and not wait for the second
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

This task delivers the two single-picture flows — the missing language later and a new Cover at any time.

## Inlined context

> Session first, then ≤ 21 MB, then the picture header, then the Issue and its variants; the Cover is processed only when the language is free. A unique violation on insert (a double send) is answered as the same 409 and the copies just written are removed. A key that does not parse, or an Issue that no longer exists (deleted in another tab), is 404.
>
> — `contracts/openapi.yaml, addVariant description, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

> Addressed by the variant id, not the issue key, so a stale tab can never replace the Cover of a variant recreated under the same key (the same rule as delete and publish, ADR-0006). Session first, then ≤ 21 MB, then the picture header and processing; then the variant row is locked and its `cover_version` set to a new value; then the old copies are removed. On any refusal the current Cover stays. Readers see the new Cover within 60 s at the same public address (new ETag).
>
> — `contracts/openapi.yaml, replaceCover description, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

> alt the variant was deleted meanwhile
>     Issues->>Disk: removes the new copies
>     Issues-->>UI: not found, the variant no longer exists
> else updated
>     Issues->>Disk: removes the old version's copies
>
> — `sad.md §6, Critical flow 3, abridged` · full text: [sad.md](../sad.md)

> | Cover replacement reaching Readers | ≤ 1 min (AC-08) | test plus a manual check on the VPS |
>
> — `spec.md §6, NFR table, replacement row, verbatim` · full text: [spec.md](../spec.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

- `addVariant` behind `POST /admin/api/issues/{key}/variants/{language}` → `201 VariantAdded { issue_key, variant }` · `400` covers · `404` Issue gone · `409 { reason: language_taken, variant_id }`.
- `replaceCover` behind `PUT /admin/api/variants/{variantId}/cover` → `200 CoverReplaced { variant }` · `400` covers · `404` variant gone.

— `contracts/openapi.yaml, operationIds addVariant + replaceCover, abridged` · full text: [openapi.yaml](../contracts/openapi.yaml)

## Acceptance criteria

### AC-03 (US-01, US-02, US-04) — error (Cover file)

> **Given** the Admin is creating an Issue, adding a Language variant, or replacing a Cover
> **When** the chosen Cover is not a JPEG, PNG or WebP picture (judged by what the file contains, not by its name; a JPEG in print colours, CMYK, is accepted), cannot be read, is larger than 10 MB, or its longer side is shorter than 600 or longer than 6 000 pixels
> **Then** the site rejects it and tells the Admin which of these is the reason; nothing is created or changed, and on a replacement the current Cover stays; the rest of the form, and any other Cover picture that meets AC-03, stays as the Admin entered or chose it
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

### AC-05 (US-02) — happy path (add the other variant; single-language Issues)

> **Given** Issue №11 of 2026 has only its Russian Language variant
> **When** the Admin adds its Ukrainian variant with a Cover that meets AC-03
> **Then** the list shows Issue №11 of 2026 with both variants; the Russian variant's state does not change, and the Ukrainian one is in the state «no articles yet», ready for its articles. An Issue with a single variant is a complete Issue — for example any issue before 2022, when the paper came out in Russian only: its variant is published and shown to Readers without waiting for the other language, the list shows the missing language neutrally as «no variant» (not as an error or unfinished work), and the public site never tells a Reader whether an Issue has, or lacks, a variant in the other language. The site does not restrict which languages an Issue of any year may have
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

### AC-06 (US-02) — domain invariant (one variant per language)

> **Given** Issue №11 of 2026 already has a Russian Language variant
> **When** the Admin tries to add another Russian variant to it
> **Then** the site blocks it, explains that an Issue has only one variant per language, and offers to replace that variant's Cover instead
>
> — `spec.md §5, AC-06, verbatim` · full text: [spec.md](../spec.md)

### AC-08 (US-04) — happy path (replace a Cover)

> **Given** the Russian variant of Issue №11 of 2026 is published
> **When** the Admin replaces its Cover with a picture that meets AC-03
> **Then** within one minute Readers see the new Cover everywhere the variant's Cover appears (archive, search results, article pages; link previews on other sites refresh by those sites' own rules); the old Cover is no longer kept, and its old address now leads to the new Cover, so links and previews already shared keep showing a Cover; the variant's articles and their addresses do not change
>
> — `spec.md §5, AC-08, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `addVariant(deps, { key, language, cover })`: parse key/language (bad → `NotFoundError`); header check → `ValidationError`; `store.findIssue` (none → `NotFoundError`); language taken → `ConflictError('language_taken', variant_id)`; process, write, `store.addVariant`; on refusal remove the new copies — `application/add-variant.ts`
- [ ] `replaceCover(deps, { variantId, cover })`: header check; process; `coverStore.write(variantId, newVersion)`; `store.replaceCoverVersion` → old version; then `coverStore.removeVersion(old)`; `NotFoundError` → remove the new copies, rethrow — `application/replace-cover.ts`
- [ ] Unit tests for both with the T3 fakes

## Edge cases

| Case | Behaviour |
|---|---|
| addVariant for a key that does not parse («2026-7») | `NotFoundError` |
| addVariant `ru` where `ru` exists | `language_taken` + existing `variant_id`, picture not processed |
| replaceCover with a bad picture | `ValidationError`; `cover_version` and files unchanged |
| replaceCover on a published variant | allowed; `published_at` untouched |
| replaceCover on a variant deleted meanwhile | `NotFoundError`; new copies removed |

## Definition of Done

**Task DoD:** Unit tests with the in-memory fakes show addVariant refuses a taken language with language_taken before processing and on a lost race, and replaceCover keeps the current Cover on any refusal and removes the old version only after the new one is committed.

- [ ] `add-variant.test.ts` and `replace-cover.test.ts` pass
- [ ] old Cover files are removed only after the new version is committed
- [ ] lint + typecheck clean
