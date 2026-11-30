---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-11-29"
feature_size: "M"
ticket: "roadmap step 3 — issue-create"
---

# 0004 — Deliver Covers as WebP copies of 1 600 and 560 pixels and discard the original

- **Status:** Accepted
- **Date:** 2026-11-29
- **Deciders:** Pavlo (Admin, site owner), during the design walk

## Context

Readers get two copies of a Cover — a full Cover (≤ 300 KB) for the Issue page and link previews, and a thumbnail (≤ 60 KB) for archive tiles and search results — and the uploaded original is discarded right after processing (spec §6). Spec §8 leaves the pixel sizes to design, with a default of 1 600 and 400 pixels on the longer side, and warns that the choice is hard to undo: with no original kept, new sizes later mean re-uploading every Cover. A newspaper front page is portrait, about 1 : 1.4. cover-archive shows at least 2 tiles per row on a 360 px screen (a tile ≈ 165 CSS pixels wide), and the site is mobile-first.

## Decision drivers

- Spec §6 «Cover size delivered to Readers» — ≤ 300 KB full, ≤ 60 KB thumbnail, no metadata, sRGB.
- cover-archive QG-3 — archive year page ≤ 1.6 MB for 24 tiles, Issue page ≤ 450 KB, usable at 360 px with 2 tiles per row.
- Phones at 2× and 3× pixel density need about 330 device pixels for a 165 px tile and about 1 100 for a full-width Cover.
- Spec §8 — irreversible once real Covers are uploaded.

## Considered options

1. **WebP, full Cover ≤ 1 600 px, thumbnail ≤ 560 px on the longer side** — thumbnail ≈ 400 px wide.
2. **WebP, full Cover ≤ 1 600 px, thumbnail ≤ 400 px** — the spec's default; thumbnail ≈ 285 px wide.
3. **WebP, full Cover ≤ 2 000 px, thumbnail ≤ 600 px.**

## Decision outcome

**Chosen:** Option 1. The full Cover is at most 1 600 pixels on its longer side (≈ 1 140 wide — sharp across a phone at 3×) and the thumbnail at most 560 (≈ 400 wide — sharp in a 2× tile). Both are WebP — about a quarter to a third smaller than JPEG at the same look and supported by every current browser — in sRGB with no metadata; a picture smaller than a target is never enlarged. If a copy exceeds its byte cap, it is re-encoded at a lower quality, step by step, until it fits; the thumbnail is made from the full copy. Option 2 is lighter but leaves tiles soft on most phones, fixable only by re-uploading every Cover. Option 3 fits 2 000 pixels into 300 KB only at a quality that smears small newspaper type, and its gain shows only on desktop screens of a mobile-first site. Closes the spec §8 open question on pixel sizes.

## Consequences

**Positive**
- Crisp tiles and Issue pages on phones within the spec's byte caps.
- One output format for every Cover; the public route serves the bytes as stored.

**Negative**
- The thumbnail sits closer to its 60 KB cap (expected 35–55 KB), so a very dense front page gets a slightly lower thumbnail quality.
- Browsers without WebP (none current) would show no Cover.

**Neutral**
- Changing sizes or format later means the Admin re-uploads every Cover — accepted by the spec (§8).

## Links

- Spec: [[../spec.md]] §6 (Cover size delivered to Readers), §8
- SAD: [[../sad.md]] §4 choice 4, §8 Image output
- Related ADR: [[0003-process-covers-in-process-with-sharp-one-at-a-time]], [[0002-keep-covers-as-version-named-files-on-the-vps-disk]]
