---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-12-04"
feature_size: "L"
ticket: ""
---

# 0002 — Keep the preview as a database record tied to the Admin session

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Pavlo (owner, Admin), during the `design` walk

## Context

After the Admin uploads a Language variant's Word file, the site shows a preview of ≈ 80 proposed articles that the Admin corrects over up to half an hour — joins, splits, exclusions, title and text edits, tags, search-engine titles and descriptions, and in a re-upload the match to each published article. The spec fixes its lifetime (AC-10): it lasts only for the Admin's current Admin session, is lost on sign-out or when the session ends, a variant has at most one preview, and uploading another file replaces it. Readers never see it (AC-16), and the archive relies on unpublished articles never sitting in the `article` table (cover-archive data-model). Admin sessions are server records in `admin_session`, deleted on sign-out and by the expiry clean-up ([admin-login ADR-0001](../../admin-login/adr/0001-keep-admin-sessions-as-server-records-behind-an-opaque-cookie.md)). The preview is ux-flows' «design input: where the preview is kept between requests».

## Decision drivers

- Exact lifetime semantics of AC-10: exactly as long as the Admin session, no longer.
- A server restart or deploy must not throw away half an hour of corrections while the Admin session itself survives it.
- Memory on a 1 GB VPS (architecture map §Constraints).
- Previews never leak into what Readers or the archive read (AC-16, cover-archive data-model).
- Every correction is a small server action (SAD §4 UI architecture); the publish rules run on the server.

## Considered options

1. **A database record tied to the Admin session** — one row per variant holding the preview document as JSON, referencing the `admin_session` row with delete-cascade.
2. **Process memory** — a map keyed by Admin session and variant, like the sign-in attempt store of admin-login.
3. **The Admin's browser** — the server returns the parsed preview, corrections live in the tab's storage, and publishing sends the whole set back for the server to re-check.

## Decision outcome

**Chosen:** Option 1. The `ingest` module keeps one preview row per Language variant (unique by variant id), referencing the Admin session that created it with `ON DELETE CASCADE`, so sign-out and the expiry clean-up remove it without any extra code. A preview is found only by the current session and the variant id; a preview of another (ended) session is never reopened, and a new upload for the variant replaces any older row. The document holds the parsed paragraphs, the proposed and corrected article boundaries, edited titles and texts, tags, search-engine fields and, in a re-upload, the match to each published article. Each correction loads the document, applies a pure function from `ingest/domain`, and stores it back with a version number, so a correction sent from a stale tab is refused instead of silently overwriting a newer one. The preview refers to the variant by id, never by issue key (issue-create §5).

## Consequences

**Positive**
- The lifetime is the session's lifetime by construction; nothing to sweep by hand.
- Corrections survive restarts and deploys; the Node process holds no preview between requests.
- Previews live in their own table, so no Reader query can reach them.

**Negative**
- One more table and its migration pair.
- Each correction rewrites a 1–2 MB document — acceptable for one Admin and a few hundred corrections per variant, wasteful at any larger scale.
- An expired session's preview stays in the database until the next expiry clean-up runs (unreachable, but present).
- A foreign key from an `ingest` table to `auth`'s `admin_session` links two modules at the schema level; `data-model` decides how it is declared without `ingest` code importing `auth`'s infra.

**Neutral**
- Moving to per-article preview rows later is a schema change inside `ingest` only.

## Links

- Spec: [[../spec.md]] AC-10, AC-11, AC-14, AC-16
- SAD: [[../sad.md]] §4, §5, §8
- Related ADR: [[0001-own-articles-in-issues-and-passages-in-search-publish-in-one-transaction]]; admin-login [[../../admin-login/adr/0001-keep-admin-sessions-as-server-records-behind-an-opaque-cookie]]
