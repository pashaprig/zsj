---
id: T25
title: "Answer a malformed multipart body with the contract's 400, not a 500"
layer: "ports"
deps: ["T24"]
acs: ["AC-02"]
files_hint: ["src/app/admin/api/_lib/upload.ts", "src/app/admin/api/upload-routes.int.test.ts"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29. The finding text in the review record is the brief; the source wins. -->

# T25 — Answer a malformed multipart body with the contract's 400, not a 500

## Origin

Review findings **F15** — [`_review/review-2026-11-29.md`](../_review/review-2026-11-29.md) (Where / Problem / Fix per finding).
ACs touched: AC-02.

## Definition of Done

- A body that is not parseable multipart (wrong boundary, cut off, wrong content type) gets 400 with the IssueInvalid envelope and nothing is stored or logged as issues.upload.failed.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
