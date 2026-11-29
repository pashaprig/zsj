---
id: T4
title: "Process Covers with sharp one at a time: header check by content, then upright sRGB WebP copies within the byte caps"
layer: "infra"
deps: ["T2", "T3"]
blocks: ["T12"]
acs: ["AC-03"]
files_hint: ["package.json", "package-lock.json", "src/modules/issues/infra/sharp-cover-processor.ts", "src/modules/issues/infra/sharp-cover-processor.test.ts", "tests/fixtures/covers/"]
owner: "Pavlo"
estimate: "M"
context_budget: "S"     # measured: 38 inlined lines
status: "done"
step: "COMMIT"
---

<!-- Self-contained task: work from what is inlined here. Every quote carries its source; the source wins.
If a slice is insufficient, ambiguous, or contradicts the code, open the named file and follow it. Do not invent the missing part. -->

# T4 — Process Covers with sharp one at a time: header check by content, then upright sRGB WebP copies within the byte caps

## Place in the sequence

- **Blocked by:** T2 — Add the Issue draft rules and the Cover input and output rules to issu…, T3 — Add ConflictError with details to the shared errors and define the Adm… · **Blocks:** T12 — Wire the Admin use cases and the publish lock helper into the issues p… · **Wave:** 2 — after its last prerequisite (T2, T3).
- **Lane:** own lane.

## Why (user story)

> **As an** Admin
> **I want** to enter an Issue's year and its number within the year and add one or both of its Language variants, each with its Cover
> **So that** I can then upload the articles of those variants
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

This task turns an accepted picture into the only two copies the site keeps, safely on the 1 GB server.

## Inlined context

> **Chosen:** Option 1. `sharp` (libvips) reads only the header to judge the type by content and the pixel size before decoding anything, refuses anything that is not JPEG, PNG or WebP, then decodes with `limitInputPixels` at 36 megapixels (6 000 × 6 000), turns the picture by its orientation metadata, converts to sRGB with the embedded profile (CMYK included), and encodes the copies without metadata. `sharp.cache(false)` and `sharp.concurrency(1)` keep libvips small; a process-wide queue lets one Cover be processed at a time, so two uploads never double the peak and the single CPU keeps serving public pages.
>
> — `adr/0003, Decision outcome, abridged` · full text: [ADR-0003](../adr/0003-process-covers-in-process-with-sharp-one-at-a-time.md)

> **Chosen:** Option 1. The full Cover is at most 1 600 pixels on its longer side (≈ 1 140 wide — sharp across a phone at 3×) and the thumbnail at most 560 (≈ 400 wide — sharp in a 2× tile). Both are WebP — about a quarter to a third smaller than JPEG at the same look and supported by every current browser — in sRGB with no metadata; a picture smaller than a target is never enlarged. If a copy exceeds its byte cap, it is re-encoded at a lower quality, step by step, until it fits; the thumbnail is made from the full copy.
>
> — `adr/0004, Decision outcome, abridged` · full text: [ADR-0004](../adr/0004-deliver-covers-as-1600-and-560-pixel-webp-copies.md)

> | Cover size delivered to Readers | ≤ 300 KB for the full Cover, ≤ 60 KB for a thumbnail; the uploaded original is never sent to Readers and is not kept — it is discarded right after the site makes its copies, so the whole archive since 2002 stays under 0.5 GB of Covers; the copies carry no picture metadata, but look as the original does in a picture viewer — the site first turns the picture the way its metadata says and converts print colours (CMYK) and other colour profiles to standard screen colours (sRGB); pixel sizes of the copies per §8 | checked in tests on the sample pictures, including a phone photo stored sideways and a CMYK JPEG |
>
> — `spec.md §6, NFR table, Cover size row, verbatim` · full text: [spec.md](../spec.md)

> | Processing the largest allowed Cover | public pages keep their own targets (article page p95 ≤ 500 ms, article-search §6) and the app never restarts or runs out of memory on the 1 GB server | timed on the VPS while the worst allowed Cover is processed: a PNG of 6 000 × 6 000 pixels, up to 10 MB |
>
> — `spec.md §6, NFR table, Processing row, verbatim` · full text: [spec.md](../spec.md)

> Tests: unit `*.test.ts` beside the code; integration `*.int.test.ts` on `createTestDb()`; sample pictures (10 MB, PNG 6 000 × 6 000, a phone photo stored sideways, a CMYK JPEG, a document renamed `.jpg`, an SVG) are test fixtures, processed by the real `sharp` — no network.
>
> — `sad.md §2, Conventions, Tests, verbatim` · full text: [sad.md](../sad.md)

> | `sharp`'s native binary missing from the standalone bundle, or built for the wrong platform — every upload fails on the VPS | Medium | CI builds on linux-x64; a build step checks the bundle contains the linux `sharp` binary; an upload in the post-deploy smoke check | Pavlo |
>
> — `sad.md §11, sharp binary row, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full ([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) · [openapi.yaml](../contracts/openapi.yaml) · [screens.md](../screens.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-03 (US-01, US-02, US-04) — error (Cover file)

> **Given** the Admin is creating an Issue, adding a Language variant, or replacing a Cover
> **When** the chosen Cover is not a JPEG, PNG or WebP picture (judged by what the file contains, not by its name; a JPEG in print colours, CMYK, is accepted), cannot be read, is larger than 10 MB, or its longer side is shorter than 600 or longer than 6 000 pixels
> **Then** the site rejects it and tells the Admin which of these is the reason; nothing is created or changed, and on a replacement the current Cover stays; the rest of the form, and any other Cover picture that meets AC-03, stays as the Admin entered or chose it
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `npm install sharp` (exact version pinned like the other deps) — `package.json`
- [ ] `readHeader(bytes)` via `sharp(bytes).metadata()` → `{ format, bytes, width, height }` or `'unreadable'`; orientation-aware longer side; never decodes pixels — `infra/sharp-cover-processor.ts`
- [ ] `process(bytes)` → `{ full, thumb }`: `limitInputPixels: 36e6`, `.rotate()`, `.toColourspace('srgb')` with the embedded ICC, resize `fit: inside, withoutEnlargement`, WebP, no metadata; step quality down until ≤ cap; thumb made from the full copy
- [ ] Module-level one-at-a-time queue (a promise chain); `sharp.cache(false)`, `sharp.concurrency(1)`
- [ ] Sample pictures generated in test setup with sharp (PNG 6 000 × 6 000, sideways JPEG with EXIF orientation 6, CMYK JPEG, 500 px PNG, SVG, `.jpg`-named text file) — no 10 MB binaries committed — `tests/fixtures/covers/`
- [ ] Unit tests: reasons, sizes, byte caps, no EXIF/ICC in output, orientation, queue concurrency = 1 — `sharp-cover-processor.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| SVG or a text file named `.jpg` | `unsupported_type`, nothing decoded |
| truncated JPEG | `unreadable` |
| phone photo stored sideways (EXIF 6) | copies are upright (width < height for a portrait page) |
| CMYK JPEG | copies in sRGB, colours as in a picture viewer |
| picture smaller than 1 600 px | never enlarged |
| full copy > 300 KB at the start quality | re-encoded at lower quality until ≤ 300 KB |
| two `process` calls at once | second starts only after the first resolves |

## Definition of Done

**Task DoD:** Tests with the real sharp on the sample pictures show each rejected header's reason, upright sRGB metadata-free WebP copies within 1600 px/300 KB and 560 px/60 KB, and that the queue never runs two Covers at once.

- [ ] `sharp-cover-processor.test.ts` passes on the generated sample pictures
- [ ] output copies carry no EXIF/XMP/ICC metadata
- [ ] lint + typecheck clean; `npm run build` still green with sharp
