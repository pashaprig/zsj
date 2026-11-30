---
id: T21
title: "Accept a phone JPEG with data after its end marker and flatten transparent PNGs onto white"
layer: "infra"
deps: []
acs: ["AC-01", "AC-03"]
files_hint: ["src/modules/issues/infra/sharp-cover-processor.ts", "src/modules/issues/infra/sharp-cover-processor.test.ts", "tests/fixtures/covers/index.ts"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29. The finding text in the review record is the brief; the source wins. -->

# T21 — Accept a phone JPEG with data after its end marker and flatten transparent PNGs onto white

## Origin

Review findings **F4, F13** — [`_review/review-2026-11-29.md`](../_review/review-2026-11-29.md) (Where / Problem / Fix per finding).
ACs touched: AC-01, AC-03.

## Definition of Done

- A JPEG with an appended block (Samsung SEFH/SEFT, Motion Photo MP4) after FF D9 is read and processed; a truncated JPEG is still refused as unreadable; an RGBA PNG with transparent pixels yields copies whose transparent areas are white, not black.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
