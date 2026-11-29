---
id: T24
title: "Add adminAction and adminRoute wrappers that never run the body without a session, and require them structurally"
layer: "ports"
deps: []
acs: ["AC-12"]
files_hint: ["src/app/admin/_lib/guard.ts", "src/app/admin/_lib/guard.test.ts", "tests/admin-guard.test.ts", "src/app/admin/api/issues/route.ts", "src/app/admin/api/issues/[key]/variants/[language]/route.ts", "src/app/admin/api/variants/[variantId]/cover/route.ts", "src/app/admin/covers/[variant]/[size]/route.ts", "src/app/admin/issues/[key]/[lang]/delete/actions.ts"]
owner: "Pavlo"
estimate: "M"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29. The finding text in the review record is the brief; the source wins. -->

# T24 — Add adminAction and adminRoute wrappers that never run the body without a session, and require them structurally

## Origin

Review findings **F11** — [`_review/review-2026-11-29.md`](../_review/review-2026-11-29.md) (Where / Problem / Fix per finding).
ACs touched: AC-12.

## Definition of Done

- adminAction(fn) returns SESSION_ENDED and adminRoute(fn) returns the 401 envelope without calling fn when there is no valid same-origin session; every Admin server action and route handler returns through them as its first statement; the structural test fails on a guard-and-branch entry point that does not use the wrapper.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
