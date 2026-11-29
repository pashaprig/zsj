---
id: T22
title: "Render the localized public not-found page for /ru/admin and any unknown public address"
layer: "ui"
deps: []
acs: ["AC-06"]
files_hint: ["src/app/[locale]/[...rest]/page.tsx","tests/public-no-admin.test.tsx"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-28. The finding text in the review record is the brief; the source wins. -->

# T22 — Render the localized public not-found page for /ru/admin and any unknown public address

## Origin

Review finding **F10** — [`_review/review-2026-11-28.md`](../_review/review-2026-11-28.md) (Where / Problem / Fix per finding).
ACs touched: AC-06.

## Definition of Done

- src/app/[locale]/[...rest]/page.tsx calls notFound(); the test asserts that /ru/admin resolves to it and that it renders the localized not-found page, not only that the matcher covers it.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
