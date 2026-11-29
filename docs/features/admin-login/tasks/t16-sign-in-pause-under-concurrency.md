---
id: T16
title: "Keep the 5-per-15-min pause under concurrent wrong attempts"
layer: "app"
deps: []
acs: ["AC-07"]
files_hint: ["src/modules/auth/application/sign-in.ts","src/modules/auth/application/sign-in.test.ts","src/modules/auth/application/ports.ts","src/modules/auth/infra/memory-attempt-store.ts"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-28. The finding text in the review record is the brief; the source wins. -->

# T16 — Keep the 5-per-15-min pause under concurrent wrong attempts

## Origin

Review finding **F1** — [`_review/review-2026-11-28.md`](../_review/review-2026-11-28.md) (Where / Problem / Fix per finding).
ACs touched: AC-07.

## Definition of Done

- Ten parallel wrong attempts from one address with a deferred fake hasher: at most 5 reach verify, the rest are refused as paused; the wrong attempt is recorded on the state re-read after verify, not on the copy read before it.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
