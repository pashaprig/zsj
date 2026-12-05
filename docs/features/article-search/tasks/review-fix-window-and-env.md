---
id: T25
title: "Evict stale addresses from the minute window and read empty search limits as not set"
layer: "infra"
deps: ["T4", "T11"]
blocks: []
acs: ["AC-03b", "AC-04"]
files_hint: ["src/modules/search/infra/minute-window.ts", "src/modules/search/infra/minute-window.test.ts", "src/shared/env/index.ts", "src/shared/env/index.test.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T25 — Evict stale addresses from the minute window and read empty search limits as not set

Follow-up from [review-2026-12-05.md](../_review/review-2026-12-05.md) **F2** + **F3** (stage-2).

## Problem

- **F2:** `allow()` trimmed only the calling address, so every address that ever searched stayed in the map for the life of the process
  (ADR-0005: «entries older than a minute are dropped on every write»).
- **F3:** `z.coerce.number()` turns `''` into `0`: `SEARCH_MIN_SIMILARITY=` set the «close enough» bar to 0, `SEARCH_MONTHLY_LIMIT=`
  failed boot.

## Edge cases

| Case | Behaviour |
|---|---|
| Address whose newest search is over a minute old, another address writes | The stale address is evicted |
| Sweep frequency | At most once a minute |
| `SEARCH_MIN_SIMILARITY=` | 0.35 (default) |
| `SEARCH_MONTHLY_LIMIT=` | 50000 (default) |

## Definition of Done

- [ ] Unit tests cover every Edge case row
- [ ] lint + typecheck + test + build green
