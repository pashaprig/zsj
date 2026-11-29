---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-11-29"
feature_size: "M"
ticket: "roadmap step 3 — issue-create"
---

# 0002 — Keep Covers as version-named files on the VPS disk

- **Status:** Accepted
- **Date:** 2026-11-29
- **Deciders:** Pavlo (Admin, site owner), during the design walk

## Context

Each Language variant has one Cover, kept as two copies the site makes — a full Cover (≤ 300 KB) and a thumbnail (≤ 60 KB); the whole archive since 2002 stays under 0.5 GB (spec §6). A Cover is replaced in place, also after publishing, and its old public address must then show the new picture within a minute (AC-08). The spec's failure-mode review rated «cover files and Issue records drifting apart or lost on a server rebuild» medium-high, and spec §6 demands 0 Covers lost across deploys and a daily backup. The architecture map planned files under `COVERS_DIR` on the VPS disk, and cover-archive's public Cover route reads them through the `CoverFiles` port with a 60-second cache and an ETag (cover-archive ADR-0002).

## Decision drivers

- Spec §6 Cover durability — 0 Covers lost across deploys, backup at least once a day.
- sad.md §1 quality goal 1 — the database and the files never disagree about which Cover is live, also after a crash mid-write.
- Spec §6 «Cover replacement reaching Readers ≤ 1 min» and AC-08 — a stable public address whose content changes.
- Budget ≤ 500–1 000 UAH a month for extra services; the Neon free tier holds 0.5 GB (architecture map §Constraints).
- AC-09 / AC-10b — an Issue's year and number can be created again after a delete, so a file named by the issue key could be mistaken for the new Issue's.

## Considered options

1. **Files on the VPS disk under `COVERS_DIR`, named by variant id and a version that the variant's row holds** — new files first, then the database commit, then the old files removed; a startup sweep removes files no row refers to.
2. **Cover bytes in PostgreSQL (`bytea`)**, written in the same transaction as the variant row.

## Decision outcome

**Chosen:** Option 1. Files live at `COVERS_DIR/<variant id>/<version>-full.webp` and `<version>-thumb.webp`; the variant row's `cover_version` names the live pair. A write puts the new pair down as temporary files and renames them, then commits the new version, then removes the previous pair; a delete commits first and removes the directory after. A crash at any point leaves at most unreferenced files, which the startup sweep removes; the database never points at a missing file. Naming by the variant id (never the issue key, never the uploaded name) keeps a recreated Issue from inheriting old files and keeps the uploaded name out of the path. The public address stays `/covers/<language>/<issue key>/<size>`, and the version doubles as its ETag, so a replacement reaches Readers within the 60-second cache. Option 2 removes the drift risk and rides on Neon's backups, but 0.5 GB of Covers fills the Neon free tier (a paid tier costs most of the monthly budget), and every Cover request becomes a database read ~30–40 ms away.

## Consequences

**Positive**
- Matches the architecture map and cover-archive's `CoverFiles` port; public Covers are read from the local disk.
- Writes are crash-safe without distributed transactions: the database decides what is live, files are only ever added or swept.
- The database keeps only text-sized rows, within the free tier.

**Negative**
- Covers and records live in two places, so the disk needs its own daily backup (open question in sad.md §11, due before deploy); without it, losing the VPS loses every Cover — the originals are not kept.
- A startup sweep and a post-deploy check (every Published variant's files exist) are extra code.

**Neutral**
- Moving the files into object storage or the database later is a copy script plus a new `CoverStore` adapter behind the same port (a few days).

## Links

- Spec: [[../spec.md]] §6 (Cover durability, Cover replacement), AC-08, AC-09, AC-11
- SAD: [[../sad.md]] §4 choice 2, §8 File storage
- Related ADR: [[0001-own-issues-and-covers-in-the-issues-module]], [[0004-deliver-covers-as-1600-and-560-pixel-webp-copies]]; cover-archive [[../../cover-archive/adr/0002-serve-public-covers-through-an-app-route-with-60-second-cache]]
