---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-12-04"
feature_size: "L"
ticket: ""
---

# 0004 — Search paragraph passages by vector similarity and show the best one as the Excerpt

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Pavlo (owner, Admin), during the `design` walk

## Context

A Reader's question in their own words must return up to 10 articles, closest first, each with the Excerpt — the 2–3 sentences of the article that best match the question (spec AC-01, feature CONTEXT «Excerpt») — and weak matches must be cut (AC-04). On the Ukrainian version, when no Ukrainian-variant article is close enough, Russian-variant articles are offered (AC-05); the language of a search is the site version's language, whatever the alphabet of the question. [ADR-0003](../../../adr/0003-use-external-embeddings-api-behind-port.md) chose an external multilingual embeddings API behind the `Embedder` port and left the model, dimension and chunking to this design. The «close enough» bar is not known until tried on real articles (spec §8, due before `tasks`).

## Decision drivers

- Search relevance: ≥ 16 of 20 owner test questions with a relevant article among the first 3 results (spec §6).
- Search p95 ≤ 1.5 s from submit to results (spec §6), including the provider call.
- One paid call per search, and spend within ≤ 1000 UAH/month for all services (spec §6).
- An Excerpt that really answers the question, also across languages for the uk→ru fallback.
- Database size on managed PostgreSQL (Neon) grows with every published variant.
- The «close enough» bar must be tunable by the owner without a code change (spec §8 default).

## Considered options

1. **Paragraph passages with vectors** — each article is cut along the paper's paragraphs into passages of about 2–3 sentences; each passage gets a vector; an article's score is its best passage, which is also its Excerpt.
2. **Hybrid: passage vectors plus PostgreSQL full-text search**, the two rankings merged by rank (reciprocal rank fusion).
3. **One vector per article** (title + opening), with the Excerpt picked at query time by word overlap with the question.

## Decision outcome

**Chosen:** Option 1.

- **Passages (`search/domain`).** An article's text is cut along its paragraphs; paragraphs shorter than about two sentences are joined with the next, longer ones are cut at sentence ends, so each passage holds about 2–3 sentences; sub-headings travel with the following paragraph. Each passage is embedded as «title + passage» so a short passage keeps its article's subject.
- **Model.** OpenAI `text-embedding-3-small` with its output reduced to 512 dimensions; each passage row stores the model id (ADR-0003). If the owner's 20-question check misses the target, the model switches to `text-embedding-3-large` at the same 512 dimensions — the same column, only a re-embedding of all passages.
- **Query (`search/application`).** The question is embedded once. The database returns the nearest passages of the search language by cosine distance; each article keeps only its best passage (its score and its Excerpt); articles below the similarity bar are dropped; at most 10 remain, closest first. On the Ukrainian version, when none remains, the same vector is searched again over Russian-variant passages — a second database read, no second paid call; on the Russian version there is no fallback. Search returns article ids, Excerpts and scores; `issues` turns the ids into cards (ADR-0001).
- **The bar.** A minimum similarity set in the server configuration, with a default chosen on the owner's 20 test questions; changing it needs a restart, not a code change.
- Whether an approximate index is needed, and the exact vector column type, are left to `data-model` (passages are filtered by language; volume is about 1 200 passages per variant).

## Consequences

**Positive**
- The Excerpt is the passage that matched — no second step to find it, and it works across languages for the fallback.
- One provider call per search keeps spend and latency low.
- A model change is a re-embedding script behind the existing port, with the model id stored per row to find stale rows.

**Negative**
- About 1 200 passages per variant: tens of MB a year in the database, which will outgrow Neon's free tier once older years are added (SAD §7, §11).
- Exact words that matter (a drug name, a surname) are matched only as well as the embedding model understands them.
- A single bar for both languages and all question lengths may need tuning after each new issue (spec §7 KPI).

**Neutral**
- Adding full-text search later (option 2) is additive: a second ranking merged into the same result list.

## Links

- Spec: [[../spec.md]] AC-01, AC-04, AC-05, §6 (latency, relevance, spend), §8 (the «close enough» bar)
- SAD: [[../sad.md]] §4, §5, §7, §10
- Related ADR: [[0001-own-articles-in-issues-and-passages-in-search-publish-in-one-transaction]]; project [[../../../adr/0003-use-external-embeddings-api-behind-port]]
