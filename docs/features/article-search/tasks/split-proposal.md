---
id: T6
title: "Propose the split of a variant into articles from paragraph styles and formatting"
layer: "domain"
deps: ["T5"]
blocks: ["T7", "T13"]
acs: ["AC-12", "AC-13b"]
files_hint: ["src/modules/ingest/domain/split-proposal.ts", "src/modules/ingest/infra/split-sample.test.ts", "tests/fixtures/docx/"]
owner: "Pavlo"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T6 — Propose the split of a variant into articles from paragraph styles and formatting

## Place in the sequence

- **Blocked by:** T5 — Read a .docx into a paragraph list with a capped unzip and an entity-free streaming XML parse · **Blocks:** T7 — Model the preview document with its corrections, search-engine prefill and publish rules, T13 — Upload a Word file into this session's preview and read the preview views · **Wave:** 2.
- **Lane:** own lane.
- **Owner input:** the expected-titles list of the sample file needs the owner's confirmation before the accuracy test is trusted.

## Why (user story)

> **As an** Admin
> **I want** to upload the Word file of one Language variant and see the articles the site found in it before anything is published
> **So that** I can correct a wrong split instead of publishing broken articles
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

This task proposes the articles the Admin sees first, so a good split is what makes «check, don't retype» possible.

## Inlined context

> **Proposing (`ingest/domain`).** A pure function scores each paragraph as a title by its style (styles whose paragraphs are short and stand out across the file rank higher), direct formatting, length and position, joins a title that continues into the next paragraph, recognises a rubric label above a title (it becomes the article's first tag, AC-13b), marks obvious non-articles (e.g. cover teaser lines) as fragments the Admin can exclude, and cuts the variant into articles in paper order. A file where no title is found is refused (AC-12). The rule is pinned by a fixture test on the sample file at ≥ 90% of titles matched.
>
> — `adr/0003`, Decision outcome «Proposing», verbatim · full text: [adr/0003](../adr/0003-read-the-docx-xml-directly-and-propose-the-split-from-paragraph-styles.md)

> the sample variant file has no generated table of contents and no standard headings; titles are marked by ~15 layout styles, some titles span two paragraphs, short letters and poems sit between long articles.
>
> — `spec.md §1`, decision refinement, abridged · full text: [spec.md](../spec.md)

> Split accuracy | on the sample Russian variant of Issue №11, the site's proposed split matches ≥ 90% of the article titles before Admin corrections | fixture test on the sample file
>
> — `spec.md §6`, NFR row, verbatim

> The sample Word file stays a fixture of the split test (ADR-0003). It is never seeded into the database. […] No fixture uses a real-looking name, address, e-mail or phone number.
>
> — `data-model.md` §Test fixtures, abridged · full text: [data-model.md](../data-model.md)

**Sample file:** `newspappers/11.2026/11 rus 2026.docx` is gitignored (real readers' letters). The accuracy test reads it when present and is skipped otherwise; the committed fixture is only `tests/fixtures/docx/issue-11-2026-ru.titles.json` — the expected titles in paper order (a title that names a private person is stored by its position instead).

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [api-sync-report.md](../contracts/api-sync-report.md) ·
[screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. Output: `ProposedArticle[]` in paper order — `{ title, titleParagraphs: number[], firstBodyParagraph, lastParagraph, rubric: string | null, fragment: boolean }` — or `{ kind: 'no_titles' }`.

## Acceptance criteria

### AC-12 — error

> **Given** the Admin is signed in
> **When** the Admin uploads a file that is not a Word document in the .docx format (an older .doc, .rtf or .odt file is rejected with a request to re-save it as .docx), cannot be read, is larger than 10 MB, or in which the site finds no article titles
> **Then** the site rejects it, tells the Admin which of these is the reason, and nothing changes in the variant
>
> — `spec.md §5, AC-12, verbatim` · full text: [spec.md](../spec.md)

### AC-13b — happy path (tagging)

> **Given** the Admin's preview of a Russian variant, where an article carries the rubric label «БРОНХИТ» in the Word file
> **When** the Admin adds tags to the articles
> **Then** the rubric label is already that article's tag — it counts for AC-13 without any action, and the Admin can remove or replace it — typing a tag suggests tags already used on Russian-variant articles, and «Бронхит», «БРОНХИТ» and « бронхит » count as the same tag, shown to the Admin in the spelling it was first saved with; the issue number is never a tag. Tags belong to one language (a Russian-variant tag is never matched with a Ukrainian-variant one) and are never shown to Readers — they only drive «Similar articles»
>
> — `spec.md §5, AC-13b, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/modules/ingest/domain/split-proposal.ts` — `proposeSplit(paragraphs: Paragraph[])`: style statistics across the file (short, standing-out styles rank higher) + direct formatting + length + position → title score; join a title continuing into the next paragraph; rubric label above a title → `rubric`; cover teaser lines → `fragment: true`; no title → `no_titles`.
- [ ] Unit tests beside it on synthetic `Paragraph[]` lists (no real text).
- [ ] Draft `tests/fixtures/docx/issue-11-2026-ru.titles.json` from the sample file; ask the owner to confirm it.
- [ ] `src/modules/ingest/infra/split-sample.test.ts` — `readDocx` (T5) + `proposeSplit` on the sample; compare proposed titles with the expected list after `tagKey`-style normalisation; assert ≥ 90%; `it.skipIf` the file is absent.

## Edge cases

| Case | Behaviour |
|---|---|
| Title printed over two paragraphs | One article, title joined with a space |
| «БРОНХИТ» rubric line above a title | Not a title; `rubric: "БРОНХИТ"` on the next article |
| Cover teaser lines before the first article | Proposed as `fragment: true` |
| Short letter or poem between long articles | Its own article when its title scores |
| A readable file with no paragraph scoring as a title | `no_titles` |
| Sample file absent (CI, a fresh clone) | Accuracy test skipped, unit tests still run |

## Definition of Done

- [ ] Unit tests cover every Edge case row
- [ ] Fixture test ≥ 90% on the sample (run locally); the owner confirmed the expected list
- [ ] `src/modules/ingest/domain/` imports no I/O
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck + test + build green
