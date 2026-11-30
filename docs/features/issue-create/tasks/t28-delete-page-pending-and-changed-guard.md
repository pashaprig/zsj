---
id: T28
title: "Disable «Скасувати» while deleting and refuse a delete whose last-variant warning no longer matches"
layer: "ui"
deps: ["T24", "T27"]
acs: ["AC-09"]
files_hint: ["src/app/admin/issues/_components/form-bits.tsx", "src/app/admin/issues/[key]/[lang]/delete/delete-form.tsx", "src/app/admin/issues/[key]/[lang]/delete/actions.ts", "src/app/admin/issues/[key]/[lang]/delete/delete-page.test.tsx", "src/modules/issues/application/admin-ports.ts", "src/modules/issues/application/delete-variant.ts", "src/modules/issues/application/delete-variant.test.ts", "src/modules/issues/application/admin-fakes.test-helpers.ts", "src/modules/issues/infra/issue-store.ts", "src/modules/issues/infra/issue-store.int.test.ts", "src/modules/issues/server.ts", "src/app/admin/_lib/strings.ts", "docs/features/issue-create/contracts/api-sync-report.md"]
owner: "Pavlo"
estimate: "M"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29. The finding text in the review record is the brief; the source wins. -->

# T28 — Disable «Скасувати» while deleting and refuse a delete whose last-variant warning no longer matches

## Origin

Review findings **F9, F12** — [`_review/review-2026-11-29.md`](../_review/review-2026-11-29.md) (Where / Problem / Fix per finding).
ACs touched: AC-09.

## Definition of Done

- While the delete runs both «Видалити» and «Скасувати» are disabled; the form sends what the Admin confirmed (one variant vs the whole Issue) and the store refuses with conflict reason issue_changed, deleting nothing, when that no longer matches; the page then shows the current question again.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
