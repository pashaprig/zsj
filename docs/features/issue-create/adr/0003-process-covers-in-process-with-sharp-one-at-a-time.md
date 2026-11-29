---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-11-29"
feature_size: "M"
ticket: "roadmap step 3 — issue-create"
---

# 0003 — Process Covers in the app process with sharp, one at a time

- **Status:** Accepted
- **Date:** 2026-11-29
- **Deciders:** Pavlo (Admin, site owner), during the design walk

## Context

Every uploaded Cover must be judged by its content (JPEG, PNG or WebP only; a CMYK JPEG accepted), checked for size and pixel dimensions, turned the way its metadata says, converted from CMYK or another colour profile to sRGB, stripped of metadata and turned into two copies (AC-03, spec §6). The site runs as one Node.js process on a VPS with 1 vCPU and 1 GB RAM, and the worst allowed input — a PNG of 6 000 × 6 000 pixels, up to 10 MB — must be processed without the app restarting or running out of memory while public pages keep their targets (spec §6). The repo has no image library yet.

## Decision drivers

- Spec §6 «Processing the largest allowed Cover» — no restart, no out-of-memory, public pages keep article page p95 ≤ 500 ms.
- Spec §6 «Cover size delivered to Readers» — correct orientation and sRGB colours from CMYK and other profiles, no metadata.
- Spec §6 latency — create with a 10 MB Cover in p95 ≤ 5 s.
- Spec §6.1 abuse cases — renamed documents, scripted vector pictures and oversized pictures must be refused by content.

## Considered options

1. **`sharp` in the app process, one Cover at a time** — read the header first, decode with a pixel limit and the library cache off, a process-wide queue of one.
2. **`sharp` in a short-lived child process per Cover** — same library, separate memory; a crash kills only the child.
3. **WebAssembly codecs in pure JavaScript (e.g. jSquash)** — no native binary.

## Decision outcome

**Chosen:** Option 1. `sharp` (libvips) reads only the header to judge the type by content and the pixel size before decoding anything, refuses anything that is not JPEG, PNG or WebP, then decodes with `limitInputPixels` at 36 megapixels (6 000 × 6 000), turns the picture by its orientation metadata, converts to sRGB with the embedded profile (CMYK included), and encodes the copies without metadata. `sharp.cache(false)` and `sharp.concurrency(1)` keep libvips small; a process-wide queue lets one Cover be processed at a time, so two uploads never double the peak and the single CPU keeps serving public pages. Option 2 meets «the app never restarts» even if a picture defeats the limits, but adds process spawning, byte passing, timeouts and a few hundred milliseconds per Cover for a risk the limits already bound; it stays the fallback (sad.md §7 threshold). Option 3 has no CMYK-to-sRGB conversion with colour profiles, which the spec requires, and decodes the whole picture into memory (~144 MB for 6 000 × 6 000), several times slower.

## Consequences

**Positive**
- One well-known library covers every rule of AC-03 and spec §6 — type by content, orientation, colour profiles, metadata stripping, WebP encoding.
- Streaming decode and the one-at-a-time queue keep the peak to tens of MB per Cover.

**Negative**
- A native dependency: the standalone bundle built in CI must carry the linux-x64 binary, and Windows development uses its own (sad.md §11).
- If a picture still exhausts memory, the whole site restarts — mitigated, not excluded, by the header check and the limits.
- A second upload waits for the first one's processing.

**Neutral**
- Moving to option 2 later wraps the same `CoverProcessor` port in a child process (about a day).

## Links

- Spec: [[../spec.md]] §6 (Processing the largest allowed Cover, Cover size delivered to Readers), §6.1, AC-03
- SAD: [[../sad.md]] §4 choice 3, §7 scaling thresholds, §11
- Related ADR: [[0004-deliver-covers-as-1600-and-560-pixel-webp-copies]], [[0005-receive-cover-uploads-in-route-handlers-that-check-the-session-first]]
