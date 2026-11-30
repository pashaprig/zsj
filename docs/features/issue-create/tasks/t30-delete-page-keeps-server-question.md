---
id: T30
title: "Keep server-owned hidden fields on refill, and document and test the changed-meanwhile delete state"
layer: "ui"
deps: []
acs: ["AC-09"]
files_hint: ["src/app/admin/_components/admin-form.tsx", "src/app/admin/_components/admin-form.test.tsx", "src/app/admin/issues/[key]/[lang]/delete/delete-form.tsx", "src/app/admin/issues/[key]/[lang]/delete/delete-page.test.tsx", "docs/features/issue-create/screens.md", "docs/features/issue-create/sad.md"]
owner: "Pavlo"
estimate: "M"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29 round 2. The finding text in the review record is the brief; the source wins. -->

# T30 — Keep server-owned hidden fields on refill, and document and test the changed-meanwhile delete state

## Origin

Review findings **R1, R3** — [`_review/review-2026-11-29-r2.md`](../_review/review-2026-11-29-r2.md) (Where / Problem / Fix per finding).
ACs touched: AC-09.

## Definition of Done

- applyDraft never writes a hidden field (refill after a refusal and the sign-in draft restore), so after issue_changed the delete page posts the refreshed lastVariant and the new question can be confirmed; screens.md SCR-05 has the conflict / issue_changed state and the deleteVariant(variantId, lastVariant) signature; sad.md §6 flow 2 has the issue_changed alt branch; a component test renders the S.changed Alert with the refreshed question.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
