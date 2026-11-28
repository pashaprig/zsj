---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-11-28"
feature_size: "S"
ticket: "roadmap step 2 — admin-login"
---

# 0002 — Check the Admin session in every Admin page and action

- **Status:** Accepted
- **Date:** 2026-11-28
- **Deciders:** Pavlo (Admin, site owner), during the design walk

## Context

The failure-mode review of the spec ranked «a lock placed only on the pages» as the sharpest risk: Next.js server actions and route handlers can be called directly, without the page that offers them, so a guard on pages leaves every later write action open (spec §1, AC-05). Every Admin area address, existing or not, must show a Visitor the same sign-in form (AC-04). The rule will be followed by issue-create and article-search, which add most of the Admin area's pages and actions, so it has to be decided once and be hard to forget.

## Decision drivers

- Spec AC-05 and the CONTEXT invariant: nothing in the Admin area can be seen or changed without a valid Admin session — pages and actions alike.
- Spec AC-04: one sign-in form for every Admin address; only a signed-in Admin learns a page does not exist.
- Spec §6: session check adds p95 ≤ 20 ms — the check must run where the in-process session cache lives (ADR-0001).
- Next.js guidance: middleware is for optimistic checks; authorization belongs next to the data.

## Considered options

1. **The guard in every Admin page and action, enforced by a structural test** — `requireAdminPage(path)` and `requireAdminAction()` from the `auth` module are the first call in every page, server action and route handler under `src/app/admin/`, including a catch-all page for unknown addresses; a test fails CI when a file there does not call them.
2. **One guard in `src/proxy.ts` for all of `/admin`** — a single check before any Admin route runs.
3. **Both: a cookie-presence filter in `src/proxy.ts` plus the full guard in every page and action** — defence in depth.

## Decision outcome

**Chosen:** Option 1. It checks the session on every path that reaches an action, whether a page offered it or not, and it runs in the same process instance as the session cache, so the check stays inside 20 ms. The structural test turns «forgot the guard» from a silent hole into a red build. Option 2 runs in a separately bundled layer that would need a database round trip per request, and a single middleware lock has been bypassed before (CVE-2025-29927). Option 3 adds a second place to keep in step with the first while adding no real protection — anyone can send a cookie that merely exists.

## Consequences

**Positive**
- The spec's sharpest failure is closed by construction and by CI, for this feature and every later one.
- The contract for issue-create and article-search is one line per file (sad.md §5 contract table).
- Unknown Admin addresses reveal nothing: the catch-all page runs the guard before «page not found».

**Negative**
- Every new Admin file must start with the guard; the structural test needs a small allow-list for files that legitimately have none (the sign-in page itself, layout, not-found) and accepts `requireSameOrigin()` alone in the sign-in and sign-out actions, which cannot require a session but must refuse cross-site requests (spec §6.1).
- The test inspects source text, so a guard hidden behind an indirection must be named in the allow-list or the test fails.

**Neutral**
- `src/proxy.ts` keeps excluding `/admin`; a cheap proxy filter can still be added later without changing the per-file guard.

## Links

- Spec: [[../spec.md]] AC-04, AC-05, §6.1
- SAD: [[../sad.md]] §4 choice 2, §5 contract table, §8 Authorization
- Related ADR: [[0001-keep-admin-sessions-as-server-records-behind-an-opaque-cookie]]
