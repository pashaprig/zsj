---
id: T26
title: "Keep the typed fields after a refused send and show «choose the file again» on forms with a CoverPicker"
layer: "ui"
deps: []
acs: ["AC-02", "AC-13"]
files_hint: ["src/app/admin/_components/admin-form.tsx", "src/app/admin/_components/admin-form.test.tsx"]
owner: "Pavlo"
estimate: "M"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29. The finding text in the review record is the brief; the source wins. -->

# T26 — Keep the typed fields after a refused send and show «choose the file again» on forms with a CoverPicker

## Origin

Review findings **F1, F2** — [`_review/review-2026-11-29.md`](../_review/review-2026-11-29.md) (Where / Problem / Fix per finding).
ACs touched: AC-02, AC-13.

## Definition of Done

- After any answer that is not ok, the fields the Admin sent (year, number, ticked languages) are put back after React's form reset; hasFileField counts a file input with no name, so the restored notice on SCR-02/03/04 includes form.chooseFileAgain.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
