---
id: T32
title: "Announce a picture-only refusal on the Add variant and Replace Cover forms and give focus a target"
layer: "ui"
deps: []
acs: ["AC-03"]
files_hint: ["src/app/admin/issues/_components/form-bits.tsx", "src/app/admin/issues/_components/form-bits.test.tsx", "src/app/admin/issues/[key]/[lang]/add/add-variant-form.tsx", "src/app/admin/issues/[key]/[lang]/cover/replace-cover-form.tsx"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29 round 2. The finding text in the review record is the brief; the source wins. -->

# T32 — Announce a picture-only refusal on the Add variant and Replace Cover forms and give focus a target

## Origin

Review findings **R4** — [`_review/review-2026-11-29-r2.md`](../_review/review-2026-11-29-r2.md) (Where / Problem / Fix per finding).
ACs touched: AC-03.

## Definition of Done

- On SCR-03 and SCR-04 an answer carrying only a cover reason renders a destructive Alert with the reason text inside FocusOnAnswer, so the focus target is not empty and the reason is announced; a test pins that a cover-only answer gives a non-empty focus target.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
