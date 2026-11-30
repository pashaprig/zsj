---
status: Accepted
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-11-29"
feature_size: "M"
ticket: "roadmap step 3 — issue-create"
---

# 0005 — Receive Cover uploads in Admin route handlers that check the session before reading the body

- **Status:** Accepted
- **Date:** 2026-11-29
- **Deciders:** Pavlo (Admin, site owner), during the design walk

## Context

Three Admin actions carry pictures: create an Issue (up to two Covers of 10 MB each), add a variant and replace a Cover. admin-login built every Admin action so far as a Next.js server action guarded by `requireAdminAction()` (admin-login ADR-0002). A server action has a 1 MB body limit by default, raised only globally (`serverActions.bodySizeLimit`), and Next.js reads and parses the whole body before the action's first line runs. Spec §6.1 lists forged uploads without a session and oversized pictures exhausting the small server among the abuse cases, and AC-12 requires that a picture sent without a session is kept nowhere. The forms must also keep chosen pictures across a refusal (AC-02, AC-03), which a plain form send cannot do.

## Decision drivers

- Spec §6.1 abuse cases — a forged or replayed upload is refused before it costs anything; an oversized picture must not exhaust memory or disk.
- AC-12, AC-13 — nothing from a request without a valid Admin session is kept.
- sad.md §1 quality goal 2 — the 1 GB server keeps serving public pages.
- admin-login's guard contract — every Admin action checks the session first, enforced by the structural test.

## Considered options

1. **Admin route handlers for the three uploads, session checked before the body is read** — the forms send with `fetch`; delete stays a server action.
2. **Server actions for everything, with the global body limit raised to 21 MB.**

## Decision outcome

**Chosen:** Option 1. Each upload is a route handler under `src/app/admin/` whose first line is `requireAdminAction()`; on refusal it answers `refuseRoute()` without touching the body. Next, a declared length over 21 MB (two 10 MB Covers plus the fields) is refused unread; only then is the multipart body parsed. nginx allows 21 MB on these three paths and keeps 1 MB elsewhere. The forms (client components on `AdminForm`) hold the chosen pictures in the page and send them with `fetch`, so a refusal returns to a form that still has its pictures; `AdminForm` counts a route's 401 as `session_ended`. Option 2 keeps one style of Admin action, but the raised limit applies to every server action on the site and Next.js buffers each such body before any guard runs, so a flood of large requests from Visitors costs memory on the 1 GB server.

## Consequences

**Positive**
- A Visitor's upload costs a cookie check, not 21 MB of memory; nothing of it is parsed or kept.
- The 21 MB limit is scoped to three routes in the app and in nginx; every other action keeps 1 MB.
- Keeping pictures in the page across refusals falls out of the `fetch` send.

**Negative**
- Two styles of Admin action (route handlers for uploads, a server action for delete); the upload routes need their own typed result shape.
- `AdminForm` needs new behaviour for route responses (sad.md §11).
- The forms need JavaScript to send — acceptable in the Admin area, which already relies on `AdminForm`.

**Neutral**
- The structural guard test already covers route handlers under `src/app/admin/`.

## Links

- Spec: [[../spec.md]] §6.1, AC-02, AC-03, AC-12, AC-13
- SAD: [[../sad.md]] §4 choice 5 and UI architecture, §8 Authorization, Upload input
- Related ADR: [[0003-process-covers-in-process-with-sharp-one-at-a-time]]; admin-login [[../../admin-login/adr/0002-check-the-admin-session-in-every-admin-page-and-action]]
