---
id: T29
title: "Render the «Номери» link on the Admin start page with the Button link primitive"
layer: "ui"
deps: []
acs: []
files_hint: ["src/app/admin/page.tsx", "src/app/admin/admin-shell.test.tsx"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29. The finding text in the review record is the brief; the source wins. -->

# T29 — Render the «Номери» link on the Admin start page with the Button link primitive

## Origin

Review findings **F18** — [`_review/review-2026-11-29.md`](../_review/review-2026-11-29.md) (Where / Problem / Fix per finding).
ACs touched: n/a (spec §6 / screens.md).

## Definition of Done

- The start page link to /admin/issues is Button asChild variant=link around next/link, like every other Admin link.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
