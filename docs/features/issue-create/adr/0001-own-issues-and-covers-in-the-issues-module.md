---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-11-29"
feature_size: "M"
ticket: "roadmap step 3 — issue-create"
---

# 0001 — Own Issues, Language variants and Covers in the `issues` module

- **Status:** Accepted
- **Date:** 2026-11-29
- **Deciders:** Pavlo (Admin, site owner), during the design walk

## Context

The spec leaves open which module owns creating an Issue and keeping its Covers (spec §8, due at design). The architecture map §Module inventory gives `ingest` «create an issue, store the cover, take article text» and `issues` the reads, and §Datastores puts a `CoverStorage` port in `ingest/infra`. Since then cover-archive has put the Issue's identity and Cover addressing into `issues`: the issue key parser and formatter, the content language, the public Cover address and the `CoverFiles` port its public Cover route reads through (cover-archive sad.md §5, §11 — «assumed until issue-create decides»). Deciding now fixes where every Issue rule lives before any table exists.

## Decision drivers

- sad.md §1 quality goal 1 — a correct, unique catalogue: the key, the uniqueness of held numbers, one variant per language and «a published variant stays» must be enforced in one place.
- Project ADR-0004 — modules talk only through `index.ts`; a rule split across two modules is a rule duplicated or a two-way dependency.
- cover-archive is being built on this branch against `issues` and its ports; changing its home costs rework there.
- article-search (step 5) needs an «import articles into an existing variant» module of its own.

## Considered options

1. **`issues` owns the whole Issue lifecycle** — tables, create / add / replace / delete / list, Cover processing and the Cover store, next to the reads; `ingest` keeps article import.
2. **`ingest` creates Issues and stores Covers, `issues` only reads** — as the architecture map describes.
3. **`issues` owns Issues and variants, a new `covers` module processes and stores the pictures** — `issues` calls `covers` through its `index.ts`.

## Decision outcome

**Chosen:** Option 1. Every Issue rule and the Cover lifecycle live with the read model cover-archive already built, so one module answers «what is an Issue and which Cover is live», and cover-archive's code stays as it is. Option 2 makes one module write the tables another reads and splits the Issue rules: `ingest` would import the issue key from `issues` while `issues` reads Cover files through `ingest` — a two-way dependency. Option 3 isolates the native image library and the filesystem, but the write order «files first, then the database, then remove the old files» is still driven from `issues`, so the extra boundary adds a module without removing coupling.

## Consequences

**Positive**
- One owner for the key, the held numbers, the variant states, the delete rule and the Cover store; cover-archive's `CoverFiles` gets its implementation in the same module.
- article-search sees Issues only through `@/modules/issues` — the existence check (its AC-17) and the publish lock helper (ADR-0006).

**Negative**
- `issues` grows: domain rules, Admin use cases, the `sharp` processor and the disk store all sit in it.
- The architecture map's module inventory and datastore rows are now out of date until `/sdd:survey` runs (sad.md §11).

**Neutral**
- Moving Cover processing to its own module later only moves `infra` code behind the same ports (about a day).

## Links

- Spec: [[../spec.md]] §1, §8
- SAD: [[../sad.md]] §4 choice 1, §5
- Related ADR: [[0002-keep-covers-as-version-named-files-on-the-vps-disk]], [[0006-serialize-delete-and-publish-by-locking-the-variant-row]]; cover-archive [[../../cover-archive/adr/0002-serve-public-covers-through-an-app-route-with-60-second-cache]]
