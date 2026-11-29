---
id: T34
title: "Bring creating an Issue with a ~10 MB Cover under the 5 s target"
layer: "infra"
deps: []
acs: []
files_hint: ["src/modules/issues/infra/sharp-cover-processor.ts", "src/modules/issues/infra/sharp-cover-processor.test.ts", "tests/issue-create-latency.int.test.ts"]
owner: "Pavlo"
estimate: "M"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29 round 2. The finding text in the review record is the brief; the source wins. -->

# T34 — Bring creating an Issue with a ~10 MB Cover under the 5 s target

## Origin

Review findings **R6** — [`_review/review-2026-11-29-r2.md`](../_review/review-2026-11-29-r2.md) (Where / Problem / Fix per finding).
No AC — spec §6 latency NFR (create ≤ 5 s with a ~10 MB Cover).

## Definition of Done

- Measured where the ~7 s goes (Cover processing vs database / disk); the product path is sped up where it is slow, or the test measures only the product's part if the harness dominates; tests/issue-create-latency.int.test.ts is green against the unchanged 5 s target from spec §6, and the full npm test is green.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
