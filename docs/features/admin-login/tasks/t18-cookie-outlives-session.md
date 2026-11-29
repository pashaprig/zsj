---
id: T18
title: "Let the session cookie outlive the session so the expired note can appear"
layer: "ui"
deps: []
acs: ["AC-09"]
files_hint: ["src/app/admin/sign-in/actions.ts","src/app/admin/sign-in/actions.test.ts"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-28. The finding text in the review record is the brief; the source wins. -->

# T18 — Let the session cookie outlive the session so the expired note can appear

## Origin

Review finding **F5** — [`_review/review-2026-11-28.md`](../_review/review-2026-11-28.md) (Where / Problem / Fix per finding).
ACs touched: AC-09.

## Definition of Done

- The sign-in action sets the cookie expiry later than result.expiresAt (the 7-day limit stays server-side); actions.test asserts it.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
