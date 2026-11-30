---
id: T33
title: "Pin AdminForm's refill wiring with a structural test"
layer: "tests"
deps: ["T30"]
acs: ["AC-02"]
files_hint: ["src/app/admin/_components/admin-form.test.tsx"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29 round 2. The finding text in the review record is the brief; the source wins. -->

# T33 — Pin AdminForm's refill wiring with a structural test

## Origin

Review findings **R5** — [`_review/review-2026-11-29-r2.md`](../_review/review-2026-11-29-r2.md) (Where / Problem / Fix per finding).
ACs touched: AC-02.

## Definition of Done

- A test fails if admin-form.tsx stops calling refillAfterAnswer from an effect keyed on the action state; no new test environment.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
