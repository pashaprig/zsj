---
id: T20
title: "Keep a sign-in whose cleanup fails and show unavailable when the session cannot be stored"
layer: "app"
deps: ["T16"]
acs: ["AC-01","AC-03"]
files_hint: ["src/modules/auth/application/sign-in.ts","src/modules/auth/application/sign-in.test.ts","src/app/admin/sign-in/actions.ts","src/app/admin/sign-in/actions.test.ts"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-28. The finding text in the review record is the brief; the source wins. -->

# T20 — Keep a sign-in whose cleanup fails and show unavailable when the session cannot be stored

## Origin

Review finding **F8** — [`_review/review-2026-11-28.md`](../_review/review-2026-11-28.md) (Where / Problem / Fix per finding).
ACs touched: AC-01, AC-03.

## Definition of Done

- A failing deleteExpired after a successful insert is logged and the sign-in still succeeds; an insert failure surfaces as the existing unavailable form state, not a crash. Tests for both paths.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
