---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-12-04"
feature_size: "L"
ticket: ""
---

# 0006 — Keep every published article address in a register that outlives its article

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Pavlo (owner, Admin), during the `design` walk

## Context

Every published article has exactly one public address on its variant's language version: the issue key followed by the title in Latin letters, e.g. `/archive/2026-11/bronhit` or `/ru/archive/2026-11/bronhit` — never an internal number (spec AC-18; article pages nest under the issue key, cover-archive SAD §4). Two articles of one variant may share a title (AC-15b). A re-upload replaces a variant's articles (AC-15): a matched article that changed its title — and so its address — must keep its old address leading to it forever; an unmatched old article is removed, and its address stays «page not found» (AC-07); an address ever published is never given to another article (AC-15b). Addresses are shared by Readers and listed by search engines, so mistakes here cannot be taken back.

## Decision drivers

- Permanent addresses (SAD §1 quality goal 2; spec AC-15, AC-15b, AC-18).
- Readable addresses with no internal number (AC-18).
- The rule «never given to another article» enforced by the database, not by careful code (replacements run in one transaction, ADR-0001).
- The article page p95 ≤ 500 ms (spec §6): resolving an address is one indexed read.

## Considered options

1. **One address register** — a table of every (variant, slug) ever published, each pointing to its article or marked removed; unique by (variant, slug).
2. **Slug on the article plus side tables** — the current slug on the article row, old slugs of renamed articles in a redirect table, slugs of removed articles in a reserved list; uniqueness checked across the three in code.

## Decision outcome

**Chosen:** Option 1, owned by `issues` (ADR-0001).

- **Slug (`issues/domain`).** The article title transliterated by the rules of the variant's language (Ukrainian by the national transliteration table, Russian by a fixed table), lower case, words joined by hyphens, cut at a whole word to at most 60 characters. A slug already in the variant's register — current, renamed or removed — gets the next free `-2`, `-3`, … suffix.
- **Register (`issues/infra`).** One row per (variant, slug) ever published, unique on that pair, pointing to an article id or marked removed. The article row names its current slug (the `slug` column cover-archive reads).
- **Resolving an address.** (language, issue key, slug) → the variant of that language and key → the register row: the article's current slug → the page; an older slug of a live article → a permanent redirect to its current address; removed or unknown → «page not found» (AC-07). Only Published variants are looked up (cover-archive `publishedIn`).
- **Publishing and replacing.** A first publish adds one row per article. In a replacement (inside the publish transaction), a matched article keeps its id, tags and search-engine fields (AC-15); if its new title gives a new slug, a row is added and the old one keeps pointing to the article; an unmatched article is deleted and its rows are marked removed; a new article gets a fresh row. Nothing is ever deleted from the register.

## Consequences

**Positive**
- «Never reused» is one unique index; a racing or buggy replacement fails instead of reusing an address.
- Renamed and removed addresses behave as the spec says with one indexed lookup.
- Addresses carry no ids; issue keys stay as the archive already formats them.

**Negative**
- The register only grows (a few hundred rows per variant over its life — negligible).
- A renamed article costs Readers one redirect on old links.

**Neutral**
- If two variants ever needed one shared address space (e.g. a future magazine under the same key), the uniqueness scope would change from the variant to the language.

## Links

- Spec: [[../spec.md]] AC-07, AC-15, AC-15b, AC-18
- SAD: [[../sad.md]] §4, §5, §8
- Related ADR: [[0001-own-articles-in-issues-and-passages-in-search-publish-in-one-transaction]]; cover-archive [[../../cover-archive/adr/0003-switch-language-through-a-year-hint-on-the-archive]]
