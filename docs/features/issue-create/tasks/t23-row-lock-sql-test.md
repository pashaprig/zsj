---
id: T23
title: "Pin the FOR UPDATE row locks of delete and the publish lock with a test"
layer: "tests"
deps: []
acs: ["AC-10", "AC-10b"]
files_hint: ["src/modules/issues/infra/issue-store.int.test.ts"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29. The finding text in the review record is the brief; the source wins. -->

# T23 — Pin the FOR UPDATE row locks of delete and the publish lock with a test

## Origin

Review findings **F14** — [`_review/review-2026-11-29.md`](../_review/review-2026-11-29.md) (Where / Problem / Fix per finding).
ACs touched: AC-10, AC-10b.

## Definition of Done

- A test fails when .for('update') is removed from the Issue-row lock in deleteVariant or from lockVariant (delete and withLockedVariant).
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
