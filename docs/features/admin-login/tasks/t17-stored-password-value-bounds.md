---
id: T17
title: "Refuse a stored password value with unusable or weak scrypt parameters"
layer: "domain"
deps: []
acs: ["AC-03"]
files_hint: ["src/modules/auth/domain/stored-password-value.ts","src/modules/auth/domain/stored-password-value.test.ts"]
owner: "Pavlo"
estimate: "S"
status: "done"
step: "COMMIT"
---

<!-- Follow-up task from review 2026-11-28. The finding text in the review record is the brief; the source wins. -->

# T17 — Refuse a stored password value with unusable or weak scrypt parameters

## Origin

Review finding **F4** — [`_review/review-2026-11-28.md`](../_review/review-2026-11-28.md) (Where / Problem / Fix per finding).
ACs touched: AC-03.

## Definition of Done

- parseStoredPasswordValue returns null (sign-in unavailable) unless N is a power of 2 in [2^14, 2^20], r in [1, 32], p in [1, 16], salt is at least 16 bytes and hash exactly 32 bytes; the value admin:password produces still parses.
- A test that fails without the change (RED quoted), then green; unit + integration + lint + typecheck clean.
