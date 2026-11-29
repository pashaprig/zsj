---
id: T24
title: "Prove a failing password check gives back its reserved attempt slot"
layer: "tests"
deps: ["T16"]
acs: ["AC-07"]
files_hint: ["src/modules/auth/application/sign-in.test.ts","src/modules/auth/application/sign-in.ts"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29. The finding text in the review record is the brief; the source wins. -->

# T24 — Prove a failing password check gives back its reserved attempt slot

## Origin

Review finding **R1** — [`_review/review-2026-11-29.md`](../_review/review-2026-11-29.md) (Where / Problem / Fix).
ACs touched: AC-07.

## Definition of Done

- A unit test where the fake `hasher.verify` throws 5 times from one address; a 6th attempt from that address then reaches verify and gets `wrong`, not `paused`.
- The test fails when the slot release is moved out of `finally` (mutation checked, RED quoted), passes against the current code; unit + integration + lint + typecheck clean.
