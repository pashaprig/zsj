---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-12-04"
feature_size: "L"
ticket: ""
---

# 0001 — Own articles in `issues` and search passages in `search`, and publish both in one locked transaction driven by `ingest`

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Pavlo (owner, Admin), during the `design` walk

## Context

Publishing a Language variant writes three things that Readers must see change at the same moment (spec AC-14, AC-15): the variant's article set (title, text, paper order, tags, search-engine fields, addresses), the search passages with their vectors, and the variant's publication marker `issue_variant.published_at`. The archive (cover-archive) already plans to read article titles in `issues/infra` and expects an `article` table with `variant_id`, `position`, `title`, `slug` and the marker written in the same transaction (cover-archive data-model §article). issue-create already exposes the publish lock `withLockedVariant(variantId, fn(variant, tx))` and requires slow work to happen before it ([issue-create ADR-0006](../../issue-create/adr/0006-serialize-delete-and-publish-by-locking-the-variant-row.md)). The architecture map assigns «Issues … and their articles» to `issues`, semantic search to `search`, and the Admin import flow to `ingest`.

## Decision drivers

- All-or-nothing publishing and replacement (SAD §1 quality goal 2; spec AC-14, AC-15).
- Readers never see an unpublished preview (spec AC-16); the archive reads articles only through a Published variant.
- Module boundaries of ADR-0004: only a module's own `infra/` touches its tables; other modules go through `index.ts` / `server.ts`.
- No rework of the cover-archive plan already in progress (its T5 reads `article` in `issues/infra`).
- Slow work (embedding ≈ 1 200 passages) must not hold the variant row lock (issue-create ADR-0006).

## Considered options

1. **Three modules, one transaction** — `issues` owns the published article set and its reads; `search` owns passages, vectors and the query; `ingest` owns the Word file, the preview and the publish orchestration, and hands the lock's transaction to the writers of both.
2. **A new `articles` module** — articles, tags, addresses and article-page reads move to a fifth module; `issues` keeps Issues, variants and Covers; cover-archive reads titles through `articles`' public API.
3. **Everything Admin-side in `ingest`** — `ingest` owns the article tables and serves the public reads too.

## Decision outcome

**Chosen:** Option 1. It matches the module inventory of the architecture map and the read contract cover-archive already builds against, and the shared transaction is exactly what issue-create's publish lock was designed for (`IssueTx` is exported for it).

- `issues` owns the tables of the published article set — articles with their text and paper position, tags, the search-engine title and description, and the address register (ADR-0006) — plus the article-page reads («More from this issue», «Similar articles»), the card data for search results, tag suggestions, and the `ArticleCounts` implementation for the Admin list. It exposes a writer that replaces a variant's article set inside a given transaction.
- `search` owns the passage table with vectors and the model id, the per-address and monthly search limits, and the search use case; it returns article ids with their Excerpt and score, and `issues` turns the ids into cards. Passages exist only for published articles, so search needs no publication join. It exposes a writer that replaces the passages of a variant's articles inside a given transaction.
- `ingest` owns reading the Word file, the split proposal, the preview (ADR-0002) and the publish rules (every article tagged, field limits). At publish it first builds the final article set and computes every passage vector **outside** any transaction, then calls `withLockedVariant(variantId, …)` and, with that one transaction, calls the `issues` writer, the `search` writer and sets `published_at` (first publish only). Any failure rolls the whole transaction back; the preview stays (AC-14).

## Consequences

**Positive**
- One commit makes articles, passages and the marker visible together; a failed publish or replacement leaves Readers' view untouched.
- cover-archive's plan and tables stay as designed; the archive's «articles only through a Published variant» join stays correct because previews never enter `article`.
- Each module keeps its own tables; no cross-module joins — search results are hydrated by a second, id-based read in `issues`.

**Negative**
- Two modules write inside a transaction they do not own; their writers must accept the `tx` from `issues` and must not open their own.
- `issues` grows by the article set, its reads and the address register.
- A search makes two database reads (passages in `search`, cards in `issues`) instead of one join.

**Neutral**
- Embeddings are paid for before the lock; a publish refused under the lock (the variant was deleted meanwhile, issue-create AC-10b) wastes that one batch of embedding calls.

## Links

- Spec: [[../spec.md]] AC-14, AC-15, AC-16
- SAD: [[../sad.md]] §4, §5
- Related ADR: [[0002-keep-the-preview-as-a-database-record-tied-to-the-admin-session]], [[0006-keep-every-published-article-address-in-a-register-that-outlives-its-article]]; issue-create [[../../issue-create/adr/0006-serialize-delete-and-publish-by-locking-the-variant-row]]
