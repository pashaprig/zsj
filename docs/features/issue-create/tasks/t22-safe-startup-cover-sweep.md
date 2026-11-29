---
id: T22
title: "Make the startup Cover sweep refuse to empty COVERS_DIR and touch only variant-id folders"
layer: "infra"
deps: []
acs: []
files_hint: ["src/modules/issues/infra/disk-cover-store.ts", "src/modules/issues/infra/disk-cover-store.int.test.ts", "src/modules/issues/infra/compose.ts", "src/modules/issues/issues-admin.int.test.ts"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-29. The finding text in the review record is the brief; the source wins. -->

# T22 — Make the startup Cover sweep refuse to empty COVERS_DIR and touch only variant-id folders

## Origin

Review findings **F10** — [`_review/review-2026-11-29.md`](../_review/review-2026-11-29.md) (Where / Problem / Fix per finding).
ACs touched: n/a (spec §6 / screens.md).

## Definition of Done

- With an empty live set the sweep removes nothing and the startup logs issues.cover.sweep.skipped; root entries whose names are not UUIDs are never removed; the normal sweep of unreferenced versions and variant folders still works.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
