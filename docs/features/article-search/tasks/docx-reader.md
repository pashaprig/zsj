---
id: T5
title: "Read a .docx into a paragraph list with a capped unzip and an entity-free streaming XML parse"
layer: "infra"
deps: []
blocks: ["T6", "T13"]
acs: ["AC-12"]
files_hint: ["src/modules/ingest/infra/docx-reader.ts", "src/modules/ingest/domain/paragraph.ts", "package.json", "package-lock.json"]
owner: "Pavlo"
estimate: "M"
context_budget: "S"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T5 — Read a .docx into a paragraph list with a capped unzip and an entity-free streaming XML parse

## Place in the sequence

- **Blocked by:** nothing — starts at once · **Blocks:** T6 — Propose the split of a variant into articles from paragraph styles and formatting, T13 — Upload a Word file into this session's preview and read the preview views · **Wave:** 1.
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** to upload the Word file of one Language variant and see the articles the site found in it before anything is published
> **So that** I can correct a wrong split instead of publishing broken articles
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

This task turns an untrusted Word file into the paragraph list the split proposal (T6) works on, and names every reason a file is refused.

## Inlined context

> **Reading (`ingest/infra`).** The upload route checks the declared size and the .docx signature first (an older .doc, .rtf or .odt is named and refused, AC-12). The zip is opened from memory; only the two XML parts are read, each with a cap on its expanded size, and the whole file is refused as unreadable when a cap is hit. The XML is parsed in a streaming, non-validating mode with DTDs and external entities refused; images, headers, footers, comments and tracked-change metadata are ignored. Parsing yields to the event loop between slices, and a process-wide queue lets one file be read at a time (as the Cover queue of issue-create ADR-0003), so public requests keep being served. The result is a list of paragraphs: text, style id and name, outline level, bold, all-capitals, font size, and whether it is in a table.
>
> — `adr/0003`, Decision outcome «Reading», verbatim · full text: [adr/0003](../adr/0003-read-the-docx-xml-directly-and-propose-the-split-from-paragraph-styles.md)

> We own a few hundred lines of reading code plus two small dependencies (a zip reader and a streaming XML parser), chosen in `tasks`.
>
> — `adr/0003`, Consequences, verbatim

**Chosen here (the ADR left it to `tasks`):** `fflate` — zip from memory with streaming inflate, so the expanded-size cap counts the real output, not the size the archive declares; `saxes` — a strict, non-validating SAX parser with no entity expansion; a `doctype` event refuses the file. The two parts are `word/document.xml` (cap 50 MB expanded) and `word/styles.xml` (cap 5 MB) — the caps are breakdown decisions.

> Preview of a Language variant after upload | ≤ 30 s for a Word file up to 10 MB
>
> — `spec.md §6`, NFR row, abridged · full text: [spec.md](../spec.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. The refusal reasons it produces are a slice of the route's `FileError.reason` (the route maps them, T16):

> `legacy_format` — an older Word, rich-text or OpenDocument file, named in `format`, to be re-saved as .docx; `not_docx` — not a .docx by its signature (the file name is ignored); `unreadable` — a .docx that cannot be read: a broken archive, a missing part, an expanded-size cap hit, or XML that does not parse or declares a DTD. `format` enum: `doc`, `rtf`, `odt`.
>
> — `contracts/openapi.yaml`, schema `FileError`, abridged · full text: [openapi.yaml](../contracts/openapi.yaml)

## Acceptance criteria

### AC-12 — error

> **Given** the Admin is signed in
> **When** the Admin uploads a file that is not a Word document in the .docx format (an older .doc, .rtf or .odt file is rejected with a request to re-save it as .docx), cannot be read, is larger than 10 MB, or in which the site finds no article titles
> **Then** the site rejects it, tells the Admin which of these is the reason, and nothing changes in the variant
>
> — `spec.md §5, AC-12, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `npm install fflate saxes` (both ship TypeScript types).
- [ ] `src/modules/ingest/domain/paragraph.ts` — `type Paragraph = { text; styleId; styleName; outlineLevel: number | null; bold; allCaps; fontSize: number | null; inTable }` (pure type).
- [ ] `src/modules/ingest/infra/docx-reader.ts` — `sniffFormat(bytes)`: OLE header `D0 CF 11 E0 A1 B1 1A E1` → `doc`; `{\rtf` → `rtf`; zip whose `mimetype` entry is `application/vnd.oasis.opendocument.text` → `odt`; zip with `word/document.xml` → docx; else `not_docx`. `readDocx(bytes)` → `Paragraph[]` or a refusal; resolves style names from `styles.xml`; bold / caps / size from run properties (direct) falling back to the paragraph style; ignores headers, footers, comments, images, tracked-change metadata; yields with `setImmediate` every few thousand nodes.
- [ ] A process-wide queue so only one file is read at a time (pattern: issue-create's Cover queue in `src/modules/issues/infra/sharp-cover-processor.ts`).
- [ ] Unit tests build small .docx files in the test with `fflate.zipSync` — no real newspaper file is committed.

## Edge cases

| Case | Behaviour |
|---|---|
| A .doc / .rtf / .odt file | `legacy_format` with `format` |
| A PNG, a PDF, a plain zip without `word/document.xml` | `not_docx` |
| Truncated zip | `unreadable` |
| `document.xml` inflating past 50 MB (zip bomb) | `unreadable`, inflation stops at the cap |
| `document.xml` with `<!DOCTYPE …>` or an entity | `unreadable` |
| Two files at once | The second waits for the first |
| Empty paragraphs | Kept out of the list |

## Definition of Done

- [ ] Unit tests cover every Edge case row and a happy file with styles, bold, caps, size and a table paragraph
- [ ] No uploaded bytes, file name or text reach a log
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
