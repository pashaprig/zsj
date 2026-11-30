---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-11-29"
feature_size: "M"
ticket: "roadmap step 3 — issue-create"
---

# 0006 — Serialize delete and publish by locking the variant row, and publish by variant id

- **Status:** Accepted
- **Date:** 2026-11-29
- **Deciders:** Pavlo (Admin, site owner), during the design walk

## Context

The Admin may delete a Language variant only while none of its articles are published; a delete must be refused also when its articles «are being published at this moment» (AC-10). A preview of a variant's articles may still be open in another tab when the variant is deleted; publishing it must then be refused, even if an Issue with the same year and number has been created again (AC-10b). Publishing belongs to article-search (its AC-14: all articles become public at once or none), so this is a contract between two features. The spec's failure-mode review rated «delete racing a publish» medium-high.

## Decision drivers

- sad.md §1 quality goal 1 — a published variant is never deleted, and no article of a deleted variant becomes public.
- AC-09 — after a delete, the same year and number can be created again.
- article-search AC-14 — publishing is all-or-nothing.
- One PostgreSQL database; one Admin, so contention is rare and only between tabs.

## Considered options

1. **Lock the variant row in both transactions; publish refers to the variant id** — delete, replace-Cover and publish each start their transaction with `SELECT … FOR UPDATE` on the variant row; article-search does its slow work before its final transaction.
2. **A «publishing since» mark with an expiry** — publish first marks the variant in a short transaction, does its slow work, then publishes and clears the mark; delete refuses while a fresh mark exists.

## Decision outcome

**Chosen:** Option 1. Whichever transaction locks the variant row second waits for the first and then sees its result: a delete after a publish sees the publication marker and refuses (AC-10); a publish after a delete finds no variant with that id and refuses (AC-10b) — a recreated Issue has new variant ids, so a stale preview can never land on it. «Being published at this moment» is the publish transaction being open. article-search must keep its preview keyed by the variant id and do its slow work (reading the Word file, embeddings) before the final transaction, which locks the row, checks it, writes the articles and the marker, and commits; `issues` exposes the lock-and-check helper through its `index.ts`. Option 2 counts the slow work as «publishing» too, but a crash leaves a stale mark that blocks deletes until it expires, and it adds a state to every check and test; the variant id is needed for AC-10b in either option.

## Consequences

**Positive**
- No new column or state: one lock and one id rule cover AC-10 and AC-10b.
- A crash anywhere leaves nothing stuck — an open transaction ends with the connection.

**Negative**
- If the Admin deletes the variant from another tab while article-search is still doing its slow work, the publish is refused rather than the delete — the spec's outcome (never both) holds, and an Admin who wanted the publish recreates the variant and uploads its articles again.
- The lock's waiting cannot be exercised on PGlite (one connection); it is checked once by hand on a real PostgreSQL database before launch (sad.md §11).
- article-search's design inherits a constraint (sad.md §5 contract).

**Neutral**
- Adding a «publishing» mark later (option 2) is one column and a check in two places (about a day).

## Links

- Spec: [[../spec.md]] AC-09, AC-10, AC-10b; article-search [[../../article-search/spec.md]] AC-10, AC-14
- SAD: [[../sad.md]] §4 choice 6, §5 contract table, §6 flow 2
- Related ADR: [[0001-own-issues-and-covers-in-the-issues-module]]
