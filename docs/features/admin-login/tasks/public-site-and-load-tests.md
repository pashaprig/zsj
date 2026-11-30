---
id: T15
title: "Test that the public site never leads to the Admin area and survives a sign-in flood"
layer: "tests"
deps: ["T12"]
blocks: []
acs: ["AC-06"]
files_hint: ["tests/public-no-admin.test.ts", "tests/load/sign-in-flood.ts", "package.json"]
owner: "Pavlo"
estimate: "M"
context_budget: "S"
status: "done"
step: "COMMIT"
---

<!-- To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T15 — Test that the public site never leads to the Admin area and survives a sign-in flood

## Place in the sequence

- **Blocked by:** T12 — sign-in page + action (the flood target) · **Blocks:** — · **Wave:** 7 — parallel with T13 and T14.
- **Lane:** shares `package.json` with T9 — serialized (T9 runs in wave 5).

## Why (user story)

> **As a** Reader
> **I want** to browse the archive and info pages in my language without ever meeting a password or a link to the Admin area
> **So that** the site stays a plain newspaper archive for me
>
> — `spec.md §4, US-07, verbatim` · full text: [spec.md](../spec.md)

This task pins the public side of the lock: no path in, and no slowdown when someone hammers the sign-in.

## Inlined context

> AC-06 […] *Non-runtime part:* «no public page links to the Admin area» is a content property — checked by a test over the public pages, not a request flow. Flow 8: `/ru/admin` → the public page not found, in that language; `/admin` → sign-in page.
>
> — `sad.md §6, coverage table AC-06 + flow 8, abridged` · full text: [sad.md](../sad.md)

> **QG-2b.** **When:** sign-in receives 10 attempts/s for 60 s, each attempt from a different address and with a wrong password (so none hits a pause). **Then:** public page latency p95 ≤ 1 s. **How verify:** load test in this feature's test suite (`npm run test:load`, `autocannon` against the built standalone server), run before release on a machine sized like the VPS (spec §6).
>
> — `sad.md §10, QG-2b, abridged` · full text: [sad.md](../sad.md)

> The sign-in flood load test (spec §6) adds the dev dependency `autocannon` and a script `npm run test:load` that runs before release against a built standalone server, outside CI.
>
> — `sad.md §2, Conventions, Tests, verbatim` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([sad.md](../sad.md) · [screens.md](../screens.md) §SCR-05/SCR-06) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-06 — cross-context

> **Given** a Reader on the public site in either language
> **When** the Reader browses the archive and info pages
> **Then** no public page links to the Admin area or asks for a password, and the Admin area appears in no public language version of the site
>
> — `spec.md §5, AC-06, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `tests/public-no-admin.test.ts` — scans `src/app/[locale]/**`, `src/components/**` and `messages/*.json` for `/admin` hrefs and `type="password"`; renders the public header/footer in both locales and asserts no `/admin` link; asserts `src/app/[locale]/admin` does not exist and the `src/proxy.ts` matcher routes `/ru/admin` to the localized not-found (not to `/admin`).
- [ ] `tests/load/sign-in-flood.ts` — `autocannon` posts wrong passwords to the sign-in action at 10 req/s for 60 s with a distinct `X-Real-IP` per request, while measuring a public page; fails if public p95 > 1 s.
- [ ] `package.json` — devDependency `autocannon`; script `"test:load"`; not part of `npm test`.

## Edge cases

| Case | Behaviour |
|---|---|
| A future public page adds a link to `/admin` | the scan test fails naming the file |
| `/ru/admin/issues` | public 404 in Russian, not the sign-in page |
| Load test run in CI | not wired — it needs a built server and runs before release only |

## Definition of Done

- [ ] `tests/public-no-admin.test.ts` passes in `npm test`.
- [ ] `npm run test:load` runs against `npm run build && npm start` locally and reports public p95; its result is recorded in the PR (the VPS-sized run happens before release).
- [ ] lint + typecheck clean
