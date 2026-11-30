---
id: T21
title: "Reword AC-01: an unknown Admin address leads to the Admin not-found page"
layer: "docs"
deps: []
acs: ["AC-01"]
files_hint: ["docs/features/admin-login/spec.md"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-28. The finding text in the review record is the brief; the source wins. -->

# T21 — Reword AC-01: an unknown Admin address leads to the Admin not-found page

## Origin

Review finding **F9** — [`_review/review-2026-11-28.md`](../_review/review-2026-11-28.md) (Where / Problem / Fix per finding).
ACs touched: AC-01.

## Definition of Done

- spec.md AC-01 says a destination outside the Admin area sends the Admin to the start page and an unknown Admin address leads to the Admin not-found page (as AC-04); no code change.
- The wording matches return-target.ts, ux-flows.md and screens.md; prettier clean.
