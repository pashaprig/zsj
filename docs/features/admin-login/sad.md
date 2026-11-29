---
status: Draft
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-11-28"
feature_size: "S"
target_surfaces: [web-frontend, cli]  # set in §4 — subset of: backend-service | web-frontend | mobile-app | desktop-app | cli | worker | library-sdk. Read (never re-derived) by api/sequences/tasks/plan-tests/review → _shared/surfaces.md
---

# Software Architecture Document — admin-login

> **Upstream:** [spec.md](spec.md) · [ux-flows.md](ux-flows.md) · [CONTEXT (project)](../../../CONTEXT.md) · [architecture map](../../architecture-map.md) · project ADRs [0001](../../adr/0001-use-nextjs-typescript-single-app.md), [0002](../../adr/0002-use-managed-postgres-with-pgvector.md), [0004](../../adr/0004-organize-code-as-feature-modules.md), [0006](../../adr/0006-ukrainian-at-root-russian-under-ru.md).

## 1. Introduction and goals

**Intent.** The Admin area gets its only lock: one Admin password, typed into a full-page sign-in form, opens an Admin session that lasts 7 days from sign-in in that browser. «Вийти» ends that session and every copy of it; a new stored password value in the server configuration ends every session after the restart. Every Admin area page and every Admin area action checks the session on its own, so an action called directly — by a script or from another site's page — is refused like a page. Five wrong attempts from one address pause sign-in for that address for 15 minutes. The Admin produces the stored password value with the site's own command and recovers access only through the server configuration. The feature adds the `auth` module, the sign-in page, the guard every later Admin area feature (issue-create, article-search) builds on, and a small command-line tool; the public site is untouched.

**Top-3 quality goals (1-liners; full scenarios in §10):**

1. **Lock integrity** — nothing in the Admin area can be seen or changed without a valid Admin session, through a page or an action, and a session ended by «Вийти», expiry or a new stored password value never opens anything again.
2. **Guessing resistance that spares the public site** — at most 5 wrong attempts per address per 15 minutes, and public pages keep p95 ≤ 1 s while sign-in is flooded.
3. **Low-friction, fast access for the Admin** — a sign-in attempt answers in p95 ≤ 1 s, the session check adds p95 ≤ 20 ms, and the Admin signs in at most once a week per browser.

**Stakeholders.**

| Role | Interest | Sign-off owner? |
|---|---|---|
| Admin | Signs in once a week, manages Issues behind the lock, signs out, rotates or recovers the Admin password through the server configuration. As the site's single owner (Pavlo), also approves this SAD and builds the feature | Yes |
| Reader | Uses the public site in either language without ever meeting a password or a link to the Admin area (AC-06) | No |

The project has exactly these two roles (CONTEXT glossary). A Visitor is not a stakeholder: it is whoever the site refuses (spec §4 note).

- **Decision override: Admin sessions are server-side records behind an opaque cookie, not an `iron-session` sealed cookie** — the architecture map §Stack names «encrypted httpOnly session cookie via `iron-session`», but a sealed cookie cannot be ended one copy at a time (AC-10) without a second, server-side revocation list — rationale: [ADR-0001](adr/0001-keep-admin-sessions-as-server-records-behind-an-opaque-cookie.md); the map line is refreshed by the next `/sdd:survey` (§11).
- **Decision override: the Admin session is checked in every Admin page and action, not by `src/app/admin/layout.tsx` + `src/proxy.ts`** — the architecture map's «Where things live» names the layout and the proxy as the guard; a layout is not re-run for every action and the proxy cannot see the in-process session cache — rationale: [ADR-0002](adr/0002-check-the-admin-session-in-every-admin-page-and-action.md) (critic, 2026-11-28).
- **Decision override: Admin area UI strings live in `src/app/admin/_lib/strings.ts`, not in `messages/{uk,ru}.json`** — CLAUDE.md puts every UI string in the two message files with identical keys, but the Admin area is Ukrainian-only and outside next-intl (ADR-0006), so it would need Ukrainian text in the Russian file — rationale: CLAUDE.md i18n now names this exception (critic, 2026-11-28).

## 2. Constraints

**Technical.**
- TypeScript (strict) on Node.js ≥ 22 ([ADR-0001](../../adr/0001-use-nextjs-typescript-single-app.md)); password hashing and keyed hashes with the built-in `node:crypto` (`scrypt`, `HMAC-SHA256`, `randomBytes`) — no new dependency.
- Next.js 16.4 App Router (server components, server actions), React 19.3, zod 4.6; the Admin area lives under `/admin`, Ukrainian-only and outside next-intl routing (`src/proxy.ts` matcher already excludes `admin` — [ADR-0006](../../adr/0006-ukrainian-at-root-russian-under-ru.md)).
- Managed PostgreSQL (Neon) through Drizzle ORM 0.45 / drizzle-kit 0.31 ([ADR-0002](../../adr/0002-use-managed-postgres-with-pgvector.md)); integration tests on PGlite 0.6. The DB is ~30–40 ms away from the VPS and the free tier adds a 0.5–1 s cold start after idle (architecture map §Constraints).
- One Next.js process (systemd) behind our own nginx on a small VPS (1 vCPU, 1 GB RAM target); nginx overwrites any client-supplied forwarding header with the real client address (architecture map §Constraints). VPS tariff not yet chosen (roadmap D2).
- Feature modules `src/modules/<m>/{domain,application,infra}` with a public `index.ts`; Next.js APIs (`cookies()`, `headers()`, `redirect()`) only in `src/app/` ([ADR-0004](../../adr/0004-organize-code-as-feature-modules.md)).
- The skeleton's env schema (`src/shared/env`) makes `ADMIN_PASSWORD_HASH` and `SESSION_SECRET` required, so a missing value stops the whole site — AC-03 needs the public site to keep working; this feature changes that (§4 choice 5).

**Organisational.**
- One developer — the Admin, i.e. the site's owner (learning while building, test-first); no launch deadline.
- Roadmap step 2: built right after the skeleton and before issue-create (step 3), cover-archive (step 4) and article-search (step 5), which all build behind this lock and reuse its guard and form helper (§5 contract table).
- Deploy (roadmap step 6) comes after all features work locally; the nginx, journald and configuration requirements in §7 are inputs to it.

**Conventions.**
- [CLAUDE.md](../../../CLAUDE.md) and [architecture map §Conventions](../../architecture-map.md#conventions-cited--the-rules-a-new-feature-must-match).
- Errors: `UnauthorizedError` / `ValidationError` from `src/shared/errors`; a refused action answers with one fixed, generic refusal (no hint about the action — AC-05). IDs: UUIDv7 (`newId()`) for session rows; the cookie carries a separate random token, never the row id.
- Config only through `getEnv()`; both auth values are declared in the zod schema and `.env.example`.
- Tests: unit `*.test.ts` beside the code; integration `*.int.test.ts` on `createTestDb()` (Vitest only — no browser e2e tool yet). The sign-in flood load test (spec §6) adds the dev dependency `autocannon` and a script `npm run test:load` that runs before release against a built standalone server, outside CI.

**Regulatory / external.**
- Personal data: the address of a failed sign-in attempt — held in process memory only for its 15-minute window; written to the application log with the time of each refused attempt and each started pause, kept 30 days, readable only by the Admin through the hosting account (spec §6.1). No accounts, no other personal data.
- Data classification: confidential — the stored password value and the session secret open the whole Admin area; neither is ever logged, committed or stored in the database.
- Security review: **required** (spec §6.1) — this feature creates the site's only authorization boundary.

## 3. Context and scope

The ЗСЖ website has a public side for Readers and an Admin area where its single owner, the Admin, adds Issues, Covers and articles. This feature puts the only lock on that area: the Admin signs in with the Admin password, keeps an Admin session for a week, and signs out at will; anyone else who reaches an Admin area address or calls an Admin area action — a Reader who typed the address, an automated scanner, another site's page — is a Visitor and gets nothing. The password is set, rotated and recovered outside the site, in the server configuration on the VPS, with a value the site's own command produces.

<!-- brownfield: scaffold skeleton + cover-archive building blocks — `src/app/admin/{layout,page}.tsx` exist with no guard; `src/modules/auth/` is an empty barrel; `src/proxy.ts` excludes `admin` from locale routing; `src/shared/env` requires ADMIN_PASSWORD_HASH (min 1) and SESSION_SECRET (min 32); no auth tables. Architecture map reflects 02dedb2 (pre-scaffold, mode greenfield-bootstrap) — run `/sdd:survey` to refresh. -->

**External systems (in / out):**

| Actor or system | Type | Interaction |
|---|---|---|
| Admin | Person | Signs in and out on the site; runs the password command on their own computer; puts the stored value into the server configuration and restarts the site through the hosting account |
| Visitor | Person (refused) | Opens Admin area addresses or triggers Admin area actions without a valid Admin session — sees only the sign-in form, or a generic refusal |
| Reader | Person | Uses the public site; never meets a password or a link to the Admin area (AC-06) |
| VPS host (nginx + server configuration) | System (ours, outside the app) | nginx terminates TLS and passes the real client address; the env file holds the stored password value and the session secret; systemd restarts the site |
| Managed PostgreSQL (Neon) | System (external) | Holds the Admin session records |

**C4 Context (L1):**

```mermaid
C4Context
    title admin-login — System Context

    Person(admin, "Admin", "Single owner: signs in, manages Issues, rotates the Admin password")
    Person_Ext(visitor, "Visitor", "Anyone reaching the Admin area without a valid Admin session")
    Person(reader, "Reader", "Uses the public site in Ukrainian or Russian")
    System(site, "ZSJ website", "Next.js app: public site, Admin area with sign-in, password command")
    System_Ext(host, "VPS host", "nginx with TLS, server configuration env file, systemd restart")
    SystemDb_Ext(db, "Managed PostgreSQL", "Neon: Admin session records")

    Rel(admin, site, "Signs in and out, uses the Admin area", "HTTPS")
    Rel(visitor, site, "Opens Admin addresses, calls Admin actions — refused", "HTTPS")
    Rel(reader, site, "Browses the public site, no password", "HTTPS")
    Rel(admin, host, "Sets the stored password value, restarts the site", "hosting account")
    Rel(host, site, "Passes the real client address, provides configuration", "HTTP, env")
    Rel(site, db, "Creates, checks and deletes Admin session records", "TLS")
```

## 4. Solution strategy

**Target surfaces: `web-frontend` + `cli`.** The sign-in page, the signed-in mark with «Вийти», the Admin area «page not found» and the shared Admin form helper are browser UI served by the existing Next.js app (`web-frontend`); the command that turns a new Admin password into the stored value (AC-12) is a console tool the Admin runs on their own computer (`cli`). No public HTTP API is authored — sign-in, sign-out and every Admin area action are server actions of the same app. The second surface is a ~one-file script that reuses the `auth` module's password rules, so it stays inline rather than an ADR (blast radius 1 of 3: legitimate alternatives only).

**UI architecture (web-frontend):** server-rendered React Server Components, rendered per request (reading the session cookie makes every Admin area route dynamic); the sign-in form and the shared Admin form helper are the only client components. Sign-in is a separate page at `/admin/sign-in` that carries the requested Admin area address as a validated return target (ux-flows left this to design). It reuses the repo's UI foundation (Tailwind + shadcn/ui in `src/components/ui/`, tokens in `src/app/globals.css`); screen-level design is deferred to the design canon and `screens`.

**Top strategic choices (the seeds for ADRs):**

1. **Admin sessions are server-side records behind an opaque cookie, cached in the process** ([ADR-0001](adr/0001-keep-admin-sessions-as-server-records-behind-an-opaque-cookie.md)) — a random token in an httpOnly cookie; the `admin_sessions` table keeps only its HMAC (keyed with the session secret), the sign-in time, the expiry (sign-in + 7 days, absolute) and a fingerprint of the stored password value. «Вийти» deletes the record (every copy dies, other browsers untouched — AC-10); a new stored value no longer matches the fingerprint (every session dies after the restart — AC-11); a missing or invalid secret accepts no session (AC-03). An in-process copy of the few live records keeps the check inside 20 ms (quality goal 3).
2. **Every Admin area page and action checks the session itself, enforced by a structural test** ([ADR-0002](adr/0002-check-the-admin-session-in-every-admin-page-and-action.md)) — the `auth` module's guard is called first by every page, server action and route handler under `src/app/admin/`, including a catch-all page for unknown addresses; a test fails CI when a file there skips it. Sign-in and sign-out, which cannot require a session, call the same-origin part of the guard (`requireSameOrigin()`) on its own. `src/proxy.ts` stays out of `/admin`. This closes the sharpest failure of the spec review — a lock on pages only (quality goal 1) — and becomes the contract issue-create and article-search follow.
3. **An expired form keeps its input in the browser tab, never on the server** — inline, not an ADR: spec AC-09, issue-create AC-13 and ux-flows Flow US-02 (form → sign-in page → the same form, file chosen again) already leave no real alternative, since the server may keep nothing from a request without a session (critic, 2026-11-28). The shared `AdminForm` client helper saves the typed fields to the tab's `sessionStorage` when an action answers «session ended», sends the Admin to sign-in with the form's address, and refills the fields after sign-in; a chosen file is chosen again (AC-09, issue-create AC-13). The server keeps nothing from a request without a session.
4. **Throttle sign-in in the process, before the password is checked, and bound the hashing cost** — an in-memory rolling window per address (one IPv4 address or one IPv6 /64, read from the header nginx sets) applies AC-07's counting rules; a paused address is refused before any hashing, so a flood cannot burn the CPU on it. Password checks use `scrypt` (N = 2^14, r = 8, p = 1, 16 MiB) with at most one check running at a time, so 10 wrong attempts per second from different addresses cost about half a CPU and leave the rest to public pages (quality goal 2). Losing the counters on a restart is accepted; an attacker cannot restart the site. Inline — blast radius 1 of 3 (the store can move to the DB in a day).
5. **The auth configuration is optional at boot and never defaulted** — `ADMIN_PASSWORD_HASH` and `SESSION_SECRET` become optional in the shared env schema; the `auth` module validates them on its own into «available» or «unavailable» (missing, unreadable stored value, secret shorter than 32 characters). Unavailable means the public site works, the sign-in form says sign-in is temporarily unavailable, no password and no session is accepted, and no built-in value is ever substituted (AC-03). Inline — one schema line plus one module function.

Each tactical decision in later sections should trace to one of these seeds. Tactical decisions that *contradict* a strategic choice are red flags — surface them in §11.

## 5. Building block view

The feature follows the repo's layered feature-module style (ADR-0004): pure rules in `auth/domain` (password policy, the address key, the rolling-window pause rules, session validity, the return-target rule), use cases in `auth/application` that receive ports (session store, password hasher, attempt store, clock), and in `auth/infra` the `scrypt` hasher, the Drizzle session repository with its in-process cache, the in-memory attempt store and the configuration reader. Thin Next.js adapters in `src/app/admin/` read the cookie and the client address and call only `@/modules/auth`. The password command in `scripts/` calls the same module, so the CLI and the site can never disagree on the password rules.

**Internal decomposition:**

```
src/modules/auth/
├── domain/        password policy (NFC, 12–128 code points), address key (IPv4 | IPv6 /64), pause rules (rolling 15-min window, 5 attempts, pause 15 min), session validity (7 days from sign-in, password fingerprint), return-target rule (Admin area path or the start page)
├── application/   signIn, checkSession, signOut, produceStoredPasswordValue; ports: SessionStore, PasswordHasher, AttemptStore, Clock
├── infra/         schema.ts (admin_sessions), session repository + in-process cache (on globalThis), scrypt hasher with a one-at-a-time limiter, in-memory attempt store, auth config reader (available | unavailable)
└── index.ts       public API: the use cases wired to infra, the guard results, the config status
src/app/admin/
├── layout.tsx                 Ukrainian-only shell; signed-in mark with «Вийти» (display only — not the guard)
├── _lib/guard.ts              requireAdminPage(path) → session or redirect to sign-in; requireAdminAction() → session or the generic refusal; requireSameOrigin() → refuses non-GET requests not sent from the site's own pages (called by requireAdminAction, and on its own by sign-in and sign-out)
├── _lib/strings.ts            Admin area UI strings (Ukrainian only)
├── _components/admin-form.tsx shared client helper: on «session ended» saves fields to sessionStorage, goes to sign-in, refills after (§4 choice 3)
├── sign-in/page.tsx + actions.ts   SCR-01: the form, messages, signIn and signOut server actions
├── page.tsx                   SCR-02 start page (guarded)
├── [...missing]/page.tsx      unknown Admin addresses: guard first, then «page not found» (AC-04)
└── not-found.tsx              SCR-04 Admin area «page not found»
scripts/admin-password.ts     cli: reads the password twice without echo, prints ADMIN_PASSWORD_HASH=… or refuses (AC-12)
src/instrumentation.ts        warms the session cache at startup
src/shared/env/index.ts       ADMIN_PASSWORD_HASH and SESSION_SECRET become optional (validated by auth)
next.config.ts                headers for /admin/*: no-store, no framing, noindex
tests/admin-guard.test.ts     structural test: every page / action / route under src/app/admin calls the guard (ADR-0002)
```

**Contract for later Admin area features** (issue-create, article-search):

| What | Rule |
|---|---|
| Every Admin page | First line `await requireAdminPage('/admin/…')`; never reads admin data before it |
| Every Admin action (server action or route handler) | First line `return adminAction(async (session) => …)` (server action) or `return adminRoute(async (session) => …)` (route handler) — the wrapper calls `requireAdminAction()` and never runs the body on refusal (issue-create review 2026-11-29 F11, admin-login review F2); on refusal does nothing else — no write, no file kept, no paid call. A server action returns the fixed result `session_ended`; a route handler returns `toErrorResponse(new UnauthorizedError('Session ended'))` — the same code and message for every action |
| Every Admin form that writes | Built on `AdminForm`, which handles `session_ended` (§4 choice 3); file fields are never restored |
| New Admin route files | Covered automatically by the structural test; a deliberate exception (layout, not-found, the sign-in page, and the sign-in/sign-out actions, which call `requireSameOrigin()` instead) needs an entry in the test's allow-list with a reason |

**C4 Container (L2):**

```mermaid
C4Container
    title admin-login — Containers

    Person(admin, "Admin", "Signs in, uses the Admin area, rotates the password")
    Person_Ext(visitor, "Visitor", "No valid Admin session")

    Container_Boundary(site, "ZSJ website — one Next.js process on the VPS") {
        Container(adminUi, "Admin area pages and actions", "Next.js App Router, React Server Components, server actions", "web-frontend: sign-in page, signed-in mark, guard on every page and action, AdminForm, Admin not-found")
        Container(authMod, "auth module", "TypeScript, domain / application / infra", "Password check, sessions with in-process cache, sign-in pause counters, config status")
        Container(publicUi, "Public pages", "Next.js App Router, next-intl", "Unchanged: no link to the Admin area")
    }

    Container(cli, "Password command", "Node.js script via tsx, run on the Admin's computer", "cli: turns a new Admin password into the stored value")
    ContainerDb(db, "Main DB", "Managed PostgreSQL (Neon)", "admin_sessions: token HMAC, sign-in time, expiry, password fingerprint")
    System_Ext(host, "VPS host", "nginx real client address, env file, systemd")

    Rel(admin, adminUi, "Signs in, signs out, uses pages and forms", "HTTPS via nginx")
    Rel(visitor, adminUi, "Opens addresses, calls actions — refused", "HTTPS via nginx")
    Rel(admin, cli, "Runs with a new password", "terminal")
    Rel(cli, authMod, "Applies the password policy and hashing", "in-process import")
    Rel(adminUi, authMod, "Checks sessions, signs in and out", "in-process")
    Rel(authMod, db, "Creates, loads and deletes session records", "Drizzle over TLS")
    Rel(host, adminUi, "Forwards requests with the real client address", "HTTP")
    Rel(host, authMod, "Provides the stored password value and session secret", "env")
```

## 6. Runtime view

**Critical flow 1: sign in** (AC-01, AC-02, AC-03, AC-07)

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Admin area pages and actions
    participant Auth as auth module
    participant DB as Main DB
    Admin->>UI: opens /admin/issues without a valid session
    UI->>Auth: check session
    Auth-->>UI: none
    UI-->>Admin: sign-in page, return target /admin/issues remembered
    Admin->>UI: submits a password
    UI->>Auth: sign in (password, address key from nginx, return target)
    alt auth configuration unavailable
        Auth-->>UI: unavailable
        UI-->>Admin: «sign-in is temporarily unavailable», nobody is let in
    else empty password
        Auth-->>UI: empty, not counted
        UI-->>Admin: «Введіть пароль»
    else address paused
        Auth-->>UI: paused, minutes left — password not checked
        UI-->>Admin: how many minutes to wait
    else wrong password
        Auth->>Auth: scrypt check (one at a time), count the attempt, start a pause at the 5th
        Auth-->>UI: wrong
        UI-->>Admin: «Неправильний пароль»
    else correct password
        Auth->>DB: creates the session record (token HMAC, sign-in time, expiry, password fingerprint)
        DB-->>Auth: ok
        Auth->>Auth: adds the record to the in-process cache, clears the address count
        Auth-->>UI: session token, safe return target
        UI-->>Admin: sets the cookie, opens /admin/issues (or the start page if the target was not an Admin area page)
    end
```

**Critical flow 2: an Admin area action** (AC-05, AC-08, AC-09, AC-10, AC-11)

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Admin area pages and actions
    participant Auth as auth module
    participant DB as Main DB
    Admin->>UI: sends an Admin form (e.g. create Issue №12)
    UI->>Auth: require Admin action (cookie, request origin)
    Auth->>Auth: looks up the token HMAC in the in-process cache, checks expiry and password fingerprint
    alt valid session from the site's own page
        Auth-->>UI: session
        UI->>DB: the action's own work (owned by issue-create, article-search)
        UI-->>Admin: result
    else request from another site, no cookie, signed out, or new stored password value
        Auth-->>UI: refused
        UI-->>Admin: fixed «session ended» answer — nothing done, nothing kept, no hint
    else signed in more than 7 days ago
        Auth-->>UI: refused, expired
        UI-->>Admin: «session ended» — AdminForm saves the typed fields in the tab, opens sign-in with the expiry note
        Admin->>UI: signs in (flow 1)
        UI-->>Admin: the same form refilled, a chosen file must be chosen again
    end
```

Flows 3–8 below (added by `sequences`) use generic participants: **user** — the Admin, a Visitor or a Reader; **ui** — the Admin area pages and actions (the public pages in flow 8); **service** — the `auth` module; **data-store** — the Main DB; **external-system** — the VPS host (server configuration + restart); **client** — the password command.

### Critical flow 3: open an Admin area page

The page-side twin of flow 2: the guard every Admin page calls first (AC-03, AC-04, AC-08, AC-09). The session check reads only the in-process cache, which flow 5 fills at startup — no data-store call per request.

```mermaid
sequenceDiagram
    autonumber
    actor U as user
    participant UI as ui
    participant S as service
    Note over U,UI: Precondition - any Admin area address, existing or not, opened in a browser
    U->>UI: opens an Admin area address
    UI->>S: require Admin page (cookie, requested path)
    S->>S: reads the auth configuration status
    alt auth configuration unavailable
        S-->>UI: refused, unavailable - no session is accepted
        UI-->>U: sign-in page says sign-in is temporarily unavailable
    else no cookie, unknown token, signed out, or a session from an older stored password value
        S->>S: token HMAC not in the cache, or its password fingerprint differs
        S-->>UI: refused, no session
        UI-->>U: the same sign-in page for every address, requested path remembered, none of the page content
    else signed in more than 7 days ago, however recently used
        S-->>UI: refused, expired
        UI-->>U: sign-in page with the session-expired note, requested path remembered
    else valid session
        S->>S: finds the token HMAC in the cache, checks 7 days from sign-in and the password fingerprint
        S-->>UI: session
        alt the address is an existing Admin area page
            UI-->>U: the page rendered fresh, without asking for the password, signed-in mark with Вийти
        else the address does not exist
            UI-->>U: Admin area page not found, link to the start page
        end
    end
    Note over U,S: Postcondition - no Admin area content and no page-not-found reaches anyone without a valid session
```

### Critical flow 4: sign out

«Вийти» ends this session and every copy of it, and only from the site's own page (AC-10, spec §6.1 cross-site forgery).

```mermaid
sequenceDiagram
    autonumber
    actor U as user
    participant UI as ui
    participant S as service
    participant D as data-store
    Note over U,UI: Precondition - the Admin is signed in, the cookie holds the session token
    U->>UI: chooses Вийти on any Admin area page
    UI->>S: sign out (cookie, request origin)
    alt request sent from another site's page
        S-->>UI: refused by the same-origin check
        UI-->>U: nothing changes, the Admin stays signed in
    else request from the site's own page
        S->>D: deletes the session record by token HMAC
        Note over S,D: deletes admin session by token HMAC (lookup key)
        D-->>S: deleted
        S->>S: removes the record from the in-process cache
        S-->>UI: signed out
        UI-->>U: clears the cookie, shows the sign-in page
    end
    Note over U,S: Later - a copy of that token taken earlier is sent from any browser
    U->>UI: opens an Admin area page or sends an action with the copied token
    UI->>S: require Admin page or action
    S->>S: token HMAC not in the cache
    S-->>UI: refused
    UI-->>U: sign-in page, or the fixed session_ended answer for an action
    Note over U,S: Postcondition - that session opens nothing anywhere, sessions in other browsers keep working
```

### Critical flow 5: restart with a new stored password value

Startup reads the configuration and warms the session cache — the only place the session check touches the data-store (AC-03, AC-11). The warm-up runs in the background, so the site serves requests without waiting for it, and a failed warm-up is logged and retried every 5 s until it succeeds; until then sessions are refused as signed out (review 2026-11-28 F6, F7).

```mermaid
sequenceDiagram
    autonumber
    actor A as user
    participant H as external-system
    participant S as service
    participant D as data-store
    participant UI as ui
    Note over A,H: Precondition - Admin sessions exist, opened under the previous stored password value
    A->>H: puts a new stored password value into the server configuration
    Note over H,S: until the restart the previous value stays in force
    A->>H: restarts the site through the hosting account
    H->>S: starts the process with the configuration
    S->>S: validates the stored password value and the session secret
    alt a value is missing or unreadable, or the secret is shorter than 32 characters
        S->>S: marks auth unavailable, logs auth.config.unavailable, substitutes no default
        Note over S,UI: the public site starts and works as usual, every sign-in and session below is refused as unavailable
    else both values valid
        S->>S: computes the password fingerprint of the new stored value
        S->>D: loads the live session records (expiry later than now)
        Note over S,D: reads live admin sessions by expiry (startup cache warm-up)
        D-->>S: records
        S->>S: caches only the records whose password fingerprint matches the new value
    end
    A->>UI: opens an Admin area page with a session opened before the restart
    UI->>S: require Admin page (flow 3)
    S-->>UI: refused, fingerprint differs - treated as signed out
    UI-->>A: sign-in page
    A->>UI: submits the old password
    UI->>S: sign in (flow 1)
    S-->>UI: wrong
    UI-->>A: Неправильний пароль
    A->>UI: submits the new password
    UI->>S: sign in (flow 1)
    S-->>UI: session
    UI-->>A: the Admin area, signed in
    Note over A,S: Postcondition - every session opened before the restart is dead, the new password is the only way in
```

### Critical flow 6: pause timeline for one address

How the rolling window, the pause and its exceptions play out over time (AC-02, AC-07). Counters live in process memory only — nothing is persisted.

```mermaid
sequenceDiagram
    autonumber
    actor V as user
    participant UI as ui
    participant S as service
    Note over V,S: Precondition - address key K (one IPv4 address, or one IPv6 /64) has no wrong attempts in the last 15 minutes
    loop wrong attempts 1 to 4 from K within 15 minutes
        V->>UI: submits a wrong password
        UI->>S: sign in (password, K)
        S->>S: K not paused, password check fails, records the attempt time for K
        S-->>UI: wrong
        UI-->>V: Неправильний пароль
    end
    V->>UI: submits a 5th wrong password from K
    UI->>S: sign in (password, K)
    S->>S: check fails, 5 wrong attempts in the rolling 15 minutes, pauses K for 15 minutes from now
    Note over S: logs auth.sign_in.refused and auth.pause.started (K, until)
    S-->>UI: wrong, paused for 15 minutes
    UI-->>V: Неправильний пароль, sign-in from this address is paused for 15 minutes
    V->>UI: submits the correct password from K during the pause
    UI->>S: sign in (password, K)
    S->>S: K paused - password not checked, attempt not counted, pause not extended
    S-->>UI: paused, minutes left
    UI-->>V: how many minutes to wait
    alt empty submission from K, paused or not
        V->>UI: submits an empty field
        UI-->>V: Введіть пароль - not an attempt, not counted
    else attempt from another address key K2
        V->>UI: submits a password from K2
        UI->>S: sign in (password, K2)
        S-->>UI: checked as usual against the count of K2 only
        UI-->>V: signed in, or Неправильний пароль
    else the Admin uses a valid session from K
        V->>UI: opens an Admin area page from K
        UI->>S: require Admin page (flow 3)
        S-->>UI: session - pauses never affect session checks
        UI-->>V: the page
    else 15 minutes after the pause started
        V->>UI: submits the correct password from K
        UI->>S: sign in (password, K)
        S->>S: pause over, K has 5 fresh attempts, password correct, clears the count for K
        S-->>UI: session (flow 1)
        UI-->>V: the Admin area
    end
    Note over V,S: Postcondition - at most 5 wrong attempts per address key per 15 minutes reach the password check
```

### Critical flow 7: produce a stored password value (password command)

The `cli` surface: the Admin runs the site's own command on their own computer (AC-12). No data-store, no network — the command calls the same `auth` password rules the site uses.

```mermaid
sequenceDiagram
    autonumber
    actor A as user
    participant C as client
    participant S as service
    Note over A,C: Precondition - run from the repository on the Admin's own computer
    A->>C: runs the password command
    C-->>A: asks for the new password twice, without echo
    A->>C: types the password twice
    alt the two entries differ
        C-->>A: refuses - the entries do not match, prints nothing
    else the two entries match
        C->>S: produce stored password value (password)
        S->>S: normalizes to NFC, counts characters as typed - a Cyrillic letter counts as a Latin one
        alt shorter than 12 characters
            S-->>C: refused, too short
            C-->>A: the password must be at least 12 characters long, nothing printed
        else longer than 128 characters
            S-->>C: refused, too long
            C-->>A: the password must be at most 128 characters long, nothing printed
        else 12 to 128 characters
            S->>S: random salt, scrypt with its cost parameters, nothing of the password dropped
            S-->>C: stored password value carrying its salt and parameters
            C-->>A: prints ADMIN_PASSWORD_HASH=value for the server configuration
        end
    end
    Note over A,S: Postcondition - the new value takes effect only after the Admin restarts the site (flow 5)
```

### Critical flow 8: a Reader on the public site

US-07 at runtime (AC-06). That no public page *links* to the Admin area is a content property checked by a test over the public pages, not a request path — this flow shows only what a request can show.

```mermaid
sequenceDiagram
    autonumber
    actor R as user
    participant UI as ui
    participant S as service
    Note over R,UI: Precondition - a Reader on the public site, Ukrainian at the root or Russian under /ru
    R->>UI: opens archive, Issue, article, search or info pages
    UI-->>R: public pages - no link to the Admin area, no password field, no session check
    alt Admin area address placed under a language version, e.g. /ru/admin
        R->>UI: types /ru/admin
        UI-->>R: the public page not found, in that language
    else Admin area address typed by hand
        R->>UI: types /admin
        UI->>S: require Admin page (flow 3)
        S-->>UI: refused, no session
        UI-->>R: sign-in page - the Reader is now a Visitor
    end
    Note over R,UI: Postcondition - no public page leads to the Admin area or asks for a password
```

**Coverage — user stories and acceptance criteria → flows:**

| Item | Shown by |
|---|---|
| US-01 Sign in | Flow 1 |
| US-02 Stay signed in for a week | Flow 3 (valid / expired page), flow 2 (expired form, refilled) |
| US-03 Sign out | Flow 4 |
| US-04 Keep Visitors out | Flow 3 (pages), flow 2 (actions), flow 1 (return target) |
| US-05 Slow down guessing | Flow 6, flow 1 (paused branch) |
| US-06 End all sessions by changing the password | Flow 7 (produce the value), flow 5 (restart) |
| US-07 Public site without a password | Flow 8 |
| AC-01 | Flow 1, branch «correct password» (safe return target) |
| AC-02 | Flow 1, branches «empty» and «wrong», flow 6 (empty not counted) |
| AC-03 | Flow 1, branch «configuration unavailable» (sign-in), flow 3 same branch (existing session), flow 5 (startup, no default) |
| AC-04 | Flow 3, branches «no session» (same form for every address) and «address does not exist» (only when signed in) |
| AC-05 | Flow 2, branch «another site, no cookie, signed out, new stored value» |
| AC-06 | Flow 8 (no password, `/ru/admin` is a public not-found, `/admin` leads to sign-in). *Non-runtime part:* «no public page links to the Admin area» is a content property — checked by a test over the public pages, not a request flow |
| AC-07 | Flow 6 (full timeline), flow 1 branch «address paused» |
| AC-08 | Flow 3, branch «valid session» |
| AC-09 | Flow 3, branch «signed in more than 7 days ago» (page), flow 2 same branch (form kept in the tab) |
| AC-10 | Flow 4 (incl. copied token, cross-site sign-out refused), flow 2 branch «signed out» |
| AC-11 | Flow 5, flow 2 branch «new stored password value» |
| AC-12 | Flow 7 |

**Flags from the runtime view (not decided here):**
- *For data-model:* `admin_sessions` is read by token HMAC (sign-out delete, flows 1/4) and by expiry at startup (flow 5 warm-up); session checks never query it per request (flow 3). Rows that expired or carry an old password fingerprint are never read again — whether they are deleted (at startup, on sign-in, or never) is data-model's call.
- *For data-model:* the pause counters (flow 6) stay in process memory — no attempts table (§4 choice 4).
- *For screens/tasks:* flow 7 shows a «the two entries do not match» refusal that follows from §5 («reads the password twice») but no AC names — covered by the command's unit test.
- No new participant beyond §5; no ADR-worthy decision surfaced.

## 7. Deployment view

No new deployment unit: the feature runs inside the existing Next.js process on the VPS; the password command runs on the Admin's own computer from the repository (`npm run admin:password`) and is not part of the standalone build. Deploy (roadmap step 6) must provide: nginx `proxy_set_header X-Real-IP $remote_addr` on every location (overwriting anything the client sent), `ADMIN_PASSWORD_HASH` and `SESSION_SECRET` in the env file outside the deploy directory, readable only by the app's system user, and a systemd restart the Admin can trigger from the hosting account. The application log is the process's standard output, collected by journald with a 30-day retention.

**Monitoring:**
- Log lines (no password, no token, no secret ever logged): `auth.sign_in.refused` (address key, reason: wrong | paused), `auth.pause.started` (address key, until), `auth.config.unavailable` (which value, at startup), `auth.client_address.missing` (warning — nginx header absent).
- Timings in the log: sign-in attempt duration and session-check duration, for the p95 targets in §10.
- No paging: one owner reads the log through the hosting account; a pause notification is an open product question (spec §8, §11).

**Scaling thresholds:**
- One process is a precondition of the in-process session cache and pause counters (ADR-0001, §4 choice 4). A second process or instance → move both to the database first.
- `scrypt` cost (N = 2^14) is tuned so one check takes ≤ ~60 ms on the VPS; if the pre-release load test shows otherwise, lower N and regenerate the stored value — the value carries its own parameters, so old and new values both verify.

## 8. Crosscutting concepts

| Concept | Convention | Where defined |
|---|---|---|
| Authentication | Admin session: random 32-byte token in cookie `zsj_admin` (HttpOnly, Secure in production, SameSite=Lax, Path=/admin), value `<token>.<sign-in time>`; server record keyed by HMAC-SHA256(session secret, token); valid for 7 days from sign-in, absolute | ADR-0001, here |
| Authorization | `requireAdminPage` first in every Admin page; every action / route handler returns through `adminAction` / `adminRoute`; structural test in CI | ADR-0002 |
| Cross-site forgery | Server actions' built-in same-origin check plus `requireSameOrigin()` refusing any non-GET request whose `Origin` (or `Sec-Fetch-Site`) is not the site itself — called inside `requireAdminAction()` for every Admin action, and directly by sign-in and sign-out | here, spec §6.1 |
| Caching and framing | `/admin/*` responses: `Cache-Control: no-store`, `Content-Security-Policy: frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Robots-Tag: noindex`; every Admin route is rendered per request | `next.config.ts`, spec §6.1 |
| Error handling | A refused server action returns the fixed result `session_ended`; a refused route handler returns `toErrorResponse(new UnauthorizedError('Session ended'))` (401, code `unauthorized`) — identical for every action, no detail; pages redirect to sign-in; unexpected errors map through `toErrorResponse` without stack traces | `src/shared/errors`, CLAUDE.md, here |
| Configuration | `ADMIN_PASSWORD_HASH` (`scrypt:<N>:<r>:<p>:<salt b64url>:<hash b64url>` — no `$`, which the Next.js env loader expands as a variable; found by `api`, 2026-11-28) and `SESSION_SECRET` (≥ 32 characters) optional in the env schema, validated by `auth`; never defaulted | `src/shared/env`, §4 choice 5 |
| Rate limiting | In-memory rolling window per address key (IPv4, or IPv6 /64; IPv4-mapped IPv6 counted as IPv4), from `X-Real-IP` only; missing header → one shared «unknown» key + warning | §4 choice 4, AC-07 |
| Logging | Structured lines on stdout (journald, 30 days); addresses only for refused attempts and pauses | spec §6.1, §7 |
| ID strategy | Session record id = UUIDv7 (`newId()`); the cookie token is separate random bytes | CLAUDE.md |
| Internationalisation | Admin area is Ukrainian-only and outside next-intl: its strings live in `src/app/admin/_lib/strings.ts`, not in `messages/{uk,ru}.json` (which must keep identical keys for the public site) | ADR-0006, CLAUDE.md i18n exception, §1 override |
| Time | A `Clock` port in `auth/application`, so expiry and pause windows are tested without waiting | here |

## 9. Architecture decisions

| # | Title | Status | Section |
|---|---|---|---|
| 0001 | Keep Admin sessions as server records behind an opaque cookie | Accepted | §4 |
| 0002 | Check the Admin session in every Admin page and action | Accepted | §4 |

ADR files live under `docs/features/admin-login/adr/NNNN-<title>.md`.

## 10. Quality requirements

**QG-1. Lock integrity**
- **When:** a Visitor without a valid Admin session opens any Admin area address (existing or not) or triggers any Admin area action directly — including with a signed-out copy of a session, a session older than 7 days, or a session opened before a new stored password value and a restart.
- **Then:** pages show only the sign-in form; actions return the fixed refusal; nothing changes, no admin data is shown, no paid work starts (AC-04, AC-05, AC-09, AC-10, AC-11).
- **How verify:** the structural test over `src/app/admin/**` (ADR-0002); integration tests of `checkSession` / `requireAdminAction` for each refusal reason on `createTestDb()`, including one that replays a copied session token after «Вийти» and after a new stored password value.

**QG-2a. Password-guessing rate per address**
- **When:** wrong passwords arrive from one address.
- **Then:** ≤ 5 wrong attempts per 15 min (≤ 480 per day); the 6th is refused without checking the password, even if correct.
- **How verify:** integration test of the pause with a fake clock (spec §6 measurement); count of refused attempts in the application log.

**QG-2b. Public site under a sign-in flood**
- **When:** sign-in receives 10 attempts/s for 60 s, each attempt from a different address and with a wrong password (so none hits a pause).
- **Then:** public page latency p95 ≤ 1 s.
- **How verify:** load test in this feature's test suite (`npm run test:load`, `autocannon` against the built standalone server), run before release on a machine sized like the VPS (spec §6).

**QG-3a. Sign-in latency**
- **When:** the Admin submits a password outside a flood.
- **Then:** latency p95 of a sign-in attempt ≤ 1 s.
- **How verify:** server timing in the application log, last 7 days (spec §6).

**QG-3b. Session-check overhead**
- **When:** a signed-in Admin opens an Admin area page or triggers an action.
- **Then:** latency p95 added by the Admin session check ≤ 20 ms.
- **How verify:** server timing of the check alone, integration test + application log (spec §6).

**QG-3c. Admin password strength**
- **When:** the Admin produces a stored value with the password command.
- **Then:** only passwords of 12–128 characters as typed (Cyrillic = Latin) are accepted.
- **How verify:** unit test of the command that produces the stored value (AC-12, spec §6).

## 11. Risks and technical debt

| Risk / debt | Severity | Mitigation | Owner |
|---|---|---|---|
| The pause relies on nginx overwriting `X-Real-IP`; if the VPS provider puts its own proxy in front, or nginx forwards a client-supplied header, a guesser rotates fake addresses and is never paused (spec §8 open question 1). Its spec due date — before this design — is **missed**: the VPS tariff (roadmap D2) is still open, so design assumes nginx is the only proxy and the due date moves to before deploy (spec §8 updated) | Medium | §7 nginx requirement; deploy smoke check sends a forged `X-Real-IP` and confirms the logged address is the real one; confirm with the provider when the VPS tariff is chosen (roadmap D2). Local development does not depend on it | Pavlo — before deploy (roadmap step 6) |
| In-process session cache and pause counters are correct only while the site is one process | Medium | One systemd process by design (project [ADR-0001](../../adr/0001-use-nextjs-typescript-single-app.md)); §7 threshold: move both to the database before adding a process | Pavlo |
| Next.js may load server code in more than one module instance (proxy bundle, route handlers), giving two caches | Medium | Cache lives on `globalThis`; the guard never runs in `src/proxy.ts`; an integration test signs out through an action and checks a page refuses the same cookie at once | Pavlo |
| `scrypt` cost vs the unknown VPS CPU: too slow breaks the flood target, too cheap weakens an offline attack on a leaked stored value | Medium | Pre-release load test (QG-2b) on a VPS-sized machine; tune N; the ≥ 12-character password carries most of the offline strength | Pavlo |
| Guessing spread over many addresses (a botnet) is held back only by password strength — accepted in spec §6.1 | Low | 12–128 characters; refused attempts visible in the log | Pavlo |
| First session check after a restart or a long idle waits for the DB cold start (0.5–1 s) | Low | Warm the cache at startup (`src/instrumentation.ts`); steady-state checks never touch the DB | Pavlo |
| Spec §8 open question 2 — notify the Admin when sign-in is being paused | Low | Default: log only (§7); decide before `/sdd:tasks admin-login` | Pavlo |
| Architecture map is stale (reflects 02dedb2, mode greenfield-bootstrap): it still names `iron-session`, places the guard in the admin layout + `src/proxy.ts`, and puts every UI string in the message files | Low | Run `/sdd:survey` after this feature is built; the three §1 overrides point here | Pavlo |

**Accepted debt (acceptable in v1, plan to fix later):**
- No list of open Admin sessions and no «sign out everywhere» button — a new stored password value plus a restart does it (AC-11).
- No audit trail of Admin sign-ins beyond the 30-day application log.
- Pause counters reset on restart.

## 12. Glossary

| Term | Meaning |
|---|---|
| Admin | The single owner of the site who signs in with the Admin password (CONTEXT) |
| Admin area | Every page and every action under `/admin`, Ukrainian-only, outside the public language versions (CONTEXT) |
| Admin password | The one secret that opens the Admin area, set in the server configuration; no username, no self-service reset (CONTEXT) |
| Admin session | Being signed in to the Admin area in one browser — here a server record plus a cookie token; ends after 7 days from sign-in, on «Вийти» or when the stored password value changes (CONTEXT, ADR-0001) |
| Visitor | Anyone reaching the Admin area without a valid Admin session (CONTEXT) |
| Reader | Anyone using the public site without signing in (CONTEXT) |
| Stored password value | The `scrypt` hash string the password command prints and the Admin puts into `ADMIN_PASSWORD_HASH`; carries its own salt and cost parameters. *Not in CONTEXT yet — glossary follow-up* |
| Session secret | `SESSION_SECRET`, ≥ 32 characters; keys the HMAC of session tokens and of the password fingerprint. *Not in CONTEXT yet* |
| Password fingerprint | A keyed hash of the stored password value saved with each session record; a different stored value ends the session (AC-11) |
| Pause | 15 minutes during which sign-in attempts from one address key are refused without checking the password (AC-07). *Not in CONTEXT yet* |
| Address key | One IPv4 address, or one IPv6 /64 block, taken from the address nginx passes |
| Return target | The Admin area address remembered on the sign-in page; anything outside the Admin area becomes the start page (AC-01) |
| Form draft | The typed fields of an Admin form, kept only in the browser tab after a «session ended» answer (§4 choice 3) |
