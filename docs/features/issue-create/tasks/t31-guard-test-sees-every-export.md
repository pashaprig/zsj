---
id: T31
title: "Make the structural guard test see every export form of an Admin entry point"
layer: "tests"
deps: []
acs: ["AC-12"]
files_hint: ["tests/admin-guard.test.ts"]
owner: "Pavlo"
estimate: "M"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29 round 2. The finding text in the review record is the brief; the source wins. -->

# T31 — Make the structural guard test see every export form of an Admin entry point

## Origin

Review findings **R2** — [`_review/review-2026-11-29-r2.md`](../_review/review-2026-11-29-r2.md) (Where / Problem / Fix per finding).
ACs touched: AC-12.

## Definition of Done

- tests/admin-guard.test.ts collects exported function declarations, exported variable statements, export { … } lists and default exports; detects 'use server' from the parsed prologue (comments allowed before it) and flags function bodies with their own 'use server'; fails on an Admin route.ts or 'use server' file with no recognised export; one fixture per form proves each is caught. All current entry points still pass.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
