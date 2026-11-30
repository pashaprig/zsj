---
id: T27
title: "Forget the server's picture reason on a new choice, focus the error summary and tie the picker buttons to their label"
layer: "ui"
deps: ["T26"]
acs: ["AC-02", "AC-03"]
files_hint: ["src/app/admin/issues/_components/cover-picker.tsx", "src/app/admin/issues/_components/cover-picker.test.tsx", "src/app/admin/issues/_components/form-bits.tsx", "src/app/admin/issues/new/create-issue-form.tsx", "src/app/admin/issues/[key]/[lang]/add/add-variant-form.tsx", "src/app/admin/issues/[key]/[lang]/cover/replace-cover-form.tsx"]
owner: "Pavlo"
estimate: "M"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29. The finding text in the review record is the brief; the source wins. -->

# T27 — Forget the server's picture reason on a new choice, focus the error summary and tie the picker buttons to their label

## Origin

Review findings **F3, F16, F17** — [`_review/review-2026-11-29.md`](../_review/review-2026-11-29.md) (Where / Problem / Fix per finding).
ACs touched: AC-02, AC-03.

## Definition of Done

- Choosing or removing a picture hides the previous send's server reason until the next answer; on a non-ok answer focus moves to the error summary / conflict / failure alert (tabIndex -1) and the per-picker message is not a second live alert; the hidden file input is out of the tab order and the visible picker buttons carry the picker label and the reason.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
