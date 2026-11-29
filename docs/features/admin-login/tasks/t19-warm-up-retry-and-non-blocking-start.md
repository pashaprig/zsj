---
id: T19
title: "Retry a failed session warm-up and never let it hold up startup"
layer: "infra"
deps: []
acs: ["AC-03","AC-08"]
files_hint: ["src/modules/auth/infra/compose.ts","src/modules/auth/auth.int.test.ts","src/instrumentation-node.ts","src/shared/db/index.ts"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-28. The finding text in the review record is the brief; the source wins. -->

# T19 — Retry a failed session warm-up and never let it hold up startup

## Origin

Review findings **F6, F7** — [`_review/review-2026-11-28.md`](../_review/review-2026-11-28.md) (Where / Problem / Fix per finding).
ACs touched: AC-03, AC-08.

## Definition of Done

- A failed warm-up is retried in the background (a few seconds apart) until it succeeds, after which a valid session is accepted; startup does not await the warm-up; the pg Pool has a few-second connectionTimeoutMillis. The int test that pinned the old outcome is updated.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
