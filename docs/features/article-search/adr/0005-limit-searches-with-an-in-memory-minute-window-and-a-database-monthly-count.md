---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-12-04"
feature_size: "L"
ticket: ""
---

# 0005 — Limit searches with an in-memory minute window per address and a database monthly count, and record the question nowhere

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Pavlo (owner, Admin), during the `design` walk

## Context

Every search costs one call to the paid embeddings provider (ADR-0004). The spec bounds that spend twice: at most 20 searches per minute from one address (one IPv4 address or one IPv6 home-network block), after which that Reader is asked to try again in a minute while others keep searching (AC-03b); and a monthly count of Reader searches per calendar month (reset on the 1st), set by the Admin in the server configuration (default 50 000), after which search is «temporarily unavailable» and the rest of the site keeps working (AC-03, §6). Publishing never counts toward it and is never blocked by it. The per-address count lives for one minute only and is never stored; Reader questions are recorded nowhere — not in the site's data, a cache, or the site's or nginx's logs (AC-03b query rule, §6.1). The question is part of the results page's address.

## Decision drivers

- Spend within the owner's budget (spec §6), including against a flood meant to burn it (§6.1 abuse case).
- Privacy of health questions (spec §6.1): nothing that stores or logs the question.
- The monthly limit must hold across restarts and deploys; publishing must not be blocked by it.
- One Next.js process on the VPS (architecture map §Constraints); admin-login already counts sign-in attempts per address in process memory with `addressKey`.

## Considered options

1. **In-memory minute window plus a database monthly count** — per-address timestamps in process memory; one counter row per month in the database, incremented atomically before each paid call.
2. **Both counts in process memory** — no table; the monthly count restarts at zero on every restart or deploy.

A spending cap in the provider account alone is excluded by spec §6: the limit must count Reader searches, be set in the server configuration, and never block publishing, which embeds through the same account. It stays only as a backstop (below).

## Decision outcome

**Chosen:** Option 1.

- **Order of checks** for a submitted question: the question rule (1–200 characters with some text, AC-02) → the per-address window → the monthly count → the provider call. A refusal at any step makes no paid call.
- **Per-address window (`search/infra`).** A process-wide map keyed by `addressKey` (the address nginx sets — architecture map §Constraints) holding only the times of the last minute's searches; entries older than a minute are dropped on every write. Lost on a restart — accepted, it only resets a one-minute window.
- **Monthly count (`search/infra`).** One row per calendar month in Europe/Kyiv time; a single statement increments it only while it is below the configured limit and reports whether it did. No row incremented → «temporarily unavailable» (AC-03). The limit is a server configuration value (default 50 000). Publishing embeds through the same port but never touches the count.
- **Provider failure.** A provider error or a timeout gives «temporarily unavailable»; the count is not given back (simplest, at most one search per failure).
- **Nothing records the question.** No cache of questions or their vectors anywhere; the search page is sent `Cache-Control: no-store` and `noindex`; the page title never repeats the question; the app never logs it — a log line names only the kind of event (limit hit, provider failure); nginx's access log for the site writes the path without the query string; the database receives the question's vector, never its text.
- As a backstop, the provider account also gets a monthly spending cap above the expected spend (operations, SAD §7).

## Consequences

**Positive**
- The monthly limit survives restarts and deploys, so a flood cannot exceed it by restarting the site.
- No question text in the database, cache or logs — only a number per month and, in memory, timestamps per address.
- The per-address limit adds no database round trip to a refused search.

**Negative**
- One more table (one row per month) and one extra database write per search.
- With a second app process (not planned), the per-address window would count per process.

**Neutral**
- The provider still receives each question's text — unavoidable for understanding it (project ADR-0003).

## Links

- Spec: [[../spec.md]] AC-02, AC-03, AC-03b, §6 (usage limit, spend), §6.1
- SAD: [[../sad.md]] §4, §7, §8, §10
- Related ADR: [[0004-search-paragraph-passages-by-vector-similarity-and-show-the-best-one-as-the-excerpt]]; project [[../../../adr/0003-use-external-embeddings-api-behind-port]]
