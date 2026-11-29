---
id: T23
title: "Prove sign-out through the public API ends the same cookie at once for every module instance"
layer: "tests"
deps: ["T19"]
acs: ["AC-10"]
files_hint: ["src/modules/auth/shared-cache.int.test.ts","src/modules/auth/infra/compose.ts"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-28. The finding text in the review record is the brief; the source wins. -->

# T23 — Prove sign-out through the public API ends the same cookie at once for every module instance

## Origin

Review finding **F11** — [`_review/review-2026-11-28.md`](../_review/review-2026-11-28.md) (Where / Problem / Fix per finding).
ACs touched: AC-10.

## Definition of Done

- An integration test through @/modules/auth on createTestDb(): sign in, signOut via the public API, checkSession on the same cookie returns none — through the globalThis singleton and the process cache, reset between tests; it fails if the cache is not shared.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
