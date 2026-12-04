---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-12-04"
feature_size: "L"
ticket: ""
---

# 0003 — Read the .docx XML directly and propose the split from paragraph styles and formatting

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Pavlo (owner, Admin), during the `design` walk

## Context

The Admin uploads one Word file (.docx, ≤ 10 MB) per Language variant, and the site must propose the split into articles (spec AC-10, AC-12). The sample variant file (`newspappers/11.2026/11 rus 2026.docx`) has no generated table of contents and no standard headings: titles are marked by ~15 layout styles, some titles span two paragraphs, rubric labels («БРОНХИТ») sit above some articles, and short letters and poems sit between long articles (spec §1 decision refinement). The split must match ≥ 90% of the titles on that file before corrections, a preview must appear within 30 s, and preparing it must not stop public pages from responding on a 1 vCPU VPS (spec §6, §6.1). An uploaded file is untrusted input.

## Decision drivers

- Split accuracy ≥ 90% on the sample Russian variant of Issue №11 (spec §6) — the rule needs paragraph style **and** direct formatting (bold, capitals, font size), paragraph length and neighbours.
- Preview ≤ 30 s for a 10 MB file; public pages keep responding meanwhile (spec §6, §6.1 abuse case «oversized or malicious upload»).
- Untrusted files: compressed-size tricks (a «zip bomb» — a small archive that expands to gigabytes) and XML external entities must not reach memory or the file system.
- Article text keeps only paragraphs and sub-headings (spec AC-06), shown as plain text (spec §6.1).
- Testable without the network or a real Word install (CLAUDE.md §Tests).

## Considered options

1. **Read the .docx ourselves** — open the zip, read only `word/document.xml` and `word/styles.xml` with an expanded-size cap, parse them with a streaming XML parser that refuses DTDs, and turn them into a list of paragraphs with their style and formatting; a pure rule in `ingest/domain` proposes the split.
2. **Use the `mammoth` library** — convert the .docx into paragraphs or HTML keyed by style names through its style map, and split on mapped title styles.

## Decision outcome

**Chosen:** Option 1. It is the only option that sees the direct formatting the paper's layout uses for titles, and it keeps the untrusted file under our own limits.

- **Reading (`ingest/infra`).** The upload route checks the declared size and the .docx signature first (an older .doc, .rtf or .odt is named and refused, AC-12). The zip is opened from memory; only the two XML parts are read, each with a cap on its expanded size, and the whole file is refused as unreadable when a cap is hit. The XML is parsed in a streaming, non-validating mode with DTDs and external entities refused; images, headers, footers, comments and tracked-change metadata are ignored. Parsing yields to the event loop between slices, and a process-wide queue lets one file be read at a time (as the Cover queue of issue-create ADR-0003), so public requests keep being served. The result is a list of paragraphs: text, style id and name, outline level, bold, all-capitals, font size, and whether it is in a table.
- **Proposing (`ingest/domain`).** A pure function scores each paragraph as a title by its style (styles whose paragraphs are short and stand out across the file rank higher), direct formatting, length and position, joins a title that continues into the next paragraph, recognises a rubric label above a title (it becomes the article's first tag, AC-13b), marks obvious non-articles (e.g. cover teaser lines) as fragments the Admin can exclude, and cuts the variant into articles in paper order. A file where no title is found is refused (AC-12). The rule is pinned by a fixture test on the sample file at ≥ 90% of titles matched.

## Consequences

**Positive**
- The split rule can use every signal the layout carries, and it is a pure, fast-to-test function.
- Zip-bomb and XML-entity attacks are stopped by our own caps before memory grows.
- Public pages keep answering while a file is read; only one file is read at a time.

**Negative**
- We own a few hundred lines of reading code plus two small dependencies (a zip reader and a streaming XML parser), chosen in `tasks`.
- The heuristic is tuned on one sample file; a variant laid out differently may split worse, and the Admin corrects it in the preview.

**Neutral**
- Supporting another format later (e.g. .odt) means a second reader producing the same paragraph list; the split rule stays.

## Links

- Spec: [[../spec.md]] AC-10, AC-12, AC-13b, §6 (split accuracy, preview time), §6.1
- SAD: [[../sad.md]] §4, §5, §8
- Related ADR: [[0002-keep-the-preview-as-a-database-record-tied-to-the-admin-session]]; issue-create [[../../issue-create/adr/0003-process-covers-in-process-with-sharp-one-at-a-time]]
