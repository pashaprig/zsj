---
id: T7
title: "Wire the four archive use cases into the issues public API and add SITE_URL to env"
layer: "wiring"
deps: ["T5", "T6"]
blocks: ["T10", "T12"]
acs: ["AC-11"]
files_hint: ["src/modules/issues/index.ts", "src/shared/env/index.ts", ".env.example", "tests/smoke.test.ts"]
owner: "Pavlo"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T7 — Wire the four archive use cases into the issues public API and add SITE_URL to env

## Place in the sequence

- **Blocked by:** T5 — archive read repository, T6 — Cover file reader · **Blocks:** T10 — archive pages, T12 — Cover route · **Wave:** 4.
- **Lane:** own lane (`src/modules/issues/index.ts` also gets T1 exports, which are already merged by then).

## Why (user story)

> **As a** Reader
> **I want** each issue and each archive year to have a stable, readable address that shows the Cover when shared and that search engines can list
> **So that** I and others can come back to an issue later or arrive at it straight from a search engine
>
> — `spec.md §4, US-05, verbatim` · full text: [spec.md](../spec.md)

This task gives pages one import (`@/modules/issues`) and the absolute site address link previews need.

## Inlined context

> └── index.ts       public API: the four use cases wired to infra, the issue-key helpers
>
> — `sad.md §5, internal decomposition, verbatim` · full text: [sad.md](../sad.md)

> The only configuration change is a new `SITE_URL` variable (declared in `src/shared/env` and `.env.example`) so link previews and the alternate-language hints carry absolute addresses.
>
> — `sad.md §7, Deployment view, verbatim` · full text: [sad.md](../sad.md)

> **Hard rule:** Outside a module, import **only** `@/modules/<module>` […] read env only via `getEnv()` (`src/shared/env`); add every new var to the zod schema and `.env.example`.
>
> — `CLAUDE.md §Code layout + §Conventions, abridged` · full text: [CLAUDE.md](../../../../CLAUDE.md)

**Fallback:** read [sad.md](../sad.md) §5 and §7. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface. Exports `listArchiveYear(lang, segment)`, `resolveArchiveYear(lang, hint?)`, `getIssuePage(lang, segment)`, `getPublicCover(lang, key, size, ifNoneMatch?)` bound to `getDb()` / `getEnv().COVERS_DIR`.

## Acceptance criteria

### AC-11 — happy path (addresses and sharing)

> **Given** the Russian variant of Issue №11 of 2026 is published
> **When** a Reader copies its Issue page address, shares it, or a search engine visits the archive
> **Then** the Issue page has exactly one address on the Russian version of the site, built from the year and the two-digit number(s) — «2026-11», «2026-03», «2026-07-08» for a double issue, never an internal number — which opens the same page for anyone; a shared link previews with the variant's Cover, the paper's name and «№11, 2026» in the language of the variant; the archive year pages and Issue pages are open to search engines, and each archive year page names its counterpart year page in the other language for search engines when that year has a published variant there
>
> — `spec.md §5, AC-11, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `src/modules/issues/index.ts` — bound use cases (lazy: no DB or env read at import time, so the smoke barrel import still passes).
- [ ] `src/shared/env/index.ts` — `SITE_URL: z.string().url()`; `.env.example` — `SITE_URL=http://localhost:3000` with a comment.
- [ ] `tests/smoke.test.ts` — add `SITE_URL` to the complete env.

## Edge cases

| Case | Behaviour |
|---|---|
| `SITE_URL` missing or not a URL | `parseEnv` throws naming `SITE_URL` |
| importing `@/modules/issues` without env set | no throw (lazy binding) |

## Definition of Done

- [ ] smoke test passes with `SITE_URL`; a test proves a missing `SITE_URL` is rejected
- [ ] lint (no-restricted-imports) + typecheck + test + build clean
