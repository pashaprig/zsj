---
status: Draft
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-11-29"
feature_size: "M"
target_surfaces: [web-frontend]  # set in §4 — subset of: backend-service | web-frontend | mobile-app | desktop-app | cli | worker | library-sdk. Read (never re-derived) by api/sequences/tasks/plan-tests/review → _shared/surfaces.md
---

# Software Architecture Document — issue-create

> **Upstream:** [spec.md](spec.md) · [ux-flows.md](ux-flows.md) · [CONTEXT (project)](../../../CONTEXT.md) · [architecture map](../../architecture-map.md) · project ADRs [0001](../../adr/0001-use-nextjs-typescript-single-app.md), [0002](../../adr/0002-use-managed-postgres-with-pgvector.md), [0004](../../adr/0004-organize-code-as-feature-modules.md), [0006](../../adr/0006-ukrainian-at-root-russian-under-ru.md) · sibling designs [admin-login sad.md](../admin-login/sad.md) (the Admin guard and `AdminForm`), [cover-archive sad.md](../cover-archive/sad.md) + [data-model.md](../cover-archive/data-model.md) (the read contract on Issues and Covers).

## 1. Introduction and goals

**Intent.** The Admin gets the place where every Issue of the paper is registered. A list of Issues by year is the hub. From it the Admin creates an Issue by its year and number — one number, or two consecutive numbers for a double issue — with one or both Language variants and a Cover for each; adds the missing variant later; replaces a Cover, also after publishing; and deletes a variant, after confirming, while none of its articles are published (an Issue goes with its last variant). Every Cover picture is judged by its content, turned the way its metadata says, converted to screen colours and kept only as two copies the site makes itself — a full Cover and a thumbnail without metadata; the uploaded original is discarded. Nothing created here reaches Readers until article-search publishes the variant's articles. The feature fills the write side of the `issues` module (Issue and Language variant records, Cover processing and storage), adds the Admin Issue pages and upload routes, and defines the delete-versus-publish contract article-search inherits; cover-archive reads what it writes.

**Top-3 quality goals (1-liners; full scenarios in §10):**

1. **A correct, unique catalogue** — exactly one Issue per year and number (a double issue holds both numbers) and one variant per language, also under a double send, a resend or two tabs; a variant with published articles is never deleted, and the preview of a deleted variant never goes public.
2. **Safe Cover processing on the 1 GB server** — the worst allowed Cover (a PNG of 6 000 × 6 000 pixels, up to 10 MB) is processed without a restart or running out of memory while public pages keep their own targets; Readers get copies of ≤ 300 KB and ≤ 60 KB with no metadata; 0 Covers lost across deploys; nothing from a request without an Admin session is ever kept.
3. **A quick Admin workflow** — create an Issue or add a variant with a Cover up to 10 MB in p95 ≤ 5 s, the list of Issues in p95 ≤ 1 s with 600 Issues, and a replaced Cover in front of Readers in ≤ 1 min.

**Stakeholders.**

| Role | Interest | Sign-off owner? |
|---|---|---|
| Admin | Registers every new Issue with its Language variants and Covers in a couple of minutes, back-fills older ones, fixes a bad Cover or a mistaken unpublished Issue alone. As the site's single owner (Pavlo), also approves this SAD and builds the feature | Yes |
| Reader | Sees a variant's Cover and number only together with its published articles, never an empty or unfinished Issue, and a corrected Cover within a minute | No |

The project has exactly these two roles (CONTEXT glossary). A Visitor is not a stakeholder: it is whoever the site refuses (spec §4 note).

- **Decision override: the `issues` module owns creating Issues and keeping Covers** — the architecture map §Module inventory gives `ingest` «create an issue, store the cover» and §Datastores puts `CoverStorage` in `ingest/infra` — rationale: [ADR-0001](adr/0001-own-issues-and-covers-in-the-issues-module.md) (closes spec §8 «which module owns creating an Issue and keeping its Covers»); the map is refreshed by the next `/sdd:survey` (§11).
- **Decision override: one Cover per Language variant, kept only as two copies the site makes** — CLAUDE.md §Storage said «one cover image per issue» — rationale: the spec §1 Issue model; CLAUDE.md §Storage is updated in this design run.
- **Decision override: «its articles are being published at this moment» (AC-10) means article-search's final publish transaction is open** — not the whole publish including its slow work (reading the Word file, embeddings). A delete during that slow work succeeds and the publish is then refused (AC-10b); the invariant «a delete and a publish never both succeed» holds either way — rationale: [ADR-0006](adr/0006-serialize-delete-and-publish-by-locking-the-variant-row.md) (critic, 2026-11-29).
- **Decision override: Cover uploads go to Admin route handlers, not server actions** — the architecture map §Frontend says «Mutations go through server actions» — rationale: [ADR-0005](adr/0005-receive-cover-uploads-in-route-handlers-that-check-the-session-first.md); delete stays a server action (critic, 2026-11-29).

## 2. Constraints

**Technical.**
- TypeScript (strict) on Node.js ≥ 22 ([project ADR-0001](../../adr/0001-use-nextjs-typescript-single-app.md)); Next.js 16.4 App Router (server components, server actions, route handlers), React 19.3, zod 4.6. The Admin area lives under `/admin`, Ukrainian-only and outside next-intl routing ([project ADR-0006](../../adr/0006-ukrainian-at-root-russian-under-ru.md)).
- Managed PostgreSQL (Neon) through Drizzle ORM 0.45 / drizzle-kit 0.31 ([project ADR-0002](../../adr/0002-use-managed-postgres-with-pgvector.md)); integration tests on PGlite 0.6 (one connection, in process). The DB is ~30–40 ms from the VPS; the free tier holds 0.5 GB and adds a 0.5–1 s cold start after idle (architecture map §Constraints).
- One Next.js process (systemd) behind our own nginx on a small VPS (1 vCPU, 1 GB RAM target; tariff open — roadmap D2); the build runs in GitHub Actions, never on the server.
- Covers live as files under `COVERS_DIR` on the VPS disk, outside the deploy directory; `COVERS_DIR` is already in the env schema and `.env.example`.
- New runtime dependency: `sharp` (libvips; prebuilt native binaries for linux-x64 and win32-x64) — [ADR-0003](adr/0003-process-covers-in-process-with-sharp-one-at-a-time.md). The standalone build must carry the linux binary.
- Feature modules `src/modules/<m>/{domain,application,infra}` with a public `index.ts`; Next.js APIs only in `src/app/` ([project ADR-0004](../../adr/0004-organize-code-as-feature-modules.md)).
- admin-login contract ([its sad.md §5](../admin-login/sad.md)): every Admin page calls `requireAdminPage` first, every Admin action returns through `adminAction(...)` and every route handler through `adminRoute(...)` (a route refuses with `refuseRoute()`); every Admin form that writes is built on `AdminForm`; `tests/admin-guard.test.ts` fails CI when a file under `src/app/admin/` skips the guard.
- cover-archive contract ([its sad.md §5](../cover-archive/sad.md), [data-model.md](../cover-archive/data-model.md)): the `issues` module's read model and its one `publishedIn(language)` condition; the public Cover route `/covers/<lang>/<issue key>/<size>` with a 60-second cache and an ETag, reading files through the `CoverFiles` port ([cover-archive ADR-0002](../cover-archive/adr/0002-serve-public-covers-through-an-app-route-with-60-second-cache.md)); the proposed tables `issue` (`year`, `number_low`, `number_high`) and `issue_variant` (`issue_id`, `language`, `published_at`), which this feature's `data-model` creates.

**Organisational.**
- One developer — the Admin, i.e. the site's owner (learning while building, test-first); no launch deadline.
- Roadmap step 3. cover-archive (step 4) is being built on this branch and already reads these tables through ports; article-search (step 5) writes the publication marker and inherits the delete-versus-publish contract (§5, [ADR-0006](adr/0006-serialize-delete-and-publish-by-locking-the-variant-row.md)).
- Deploy (roadmap step 6) comes after all features work locally; the nginx body limit, the sharp binary and the `COVERS_DIR` backup in §7 are inputs to it.

**Conventions.**
- [CLAUDE.md](../../../CLAUDE.md) and [architecture map §Conventions](../../architecture-map.md#conventions-cited--the-rules-a-new-feature-must-match).
- Errors: `ValidationError` / `NotFoundError` / `UnauthorizedError` from `src/shared/errors`, plus a new `ConflictError` (409, code `conflict`) for «this Issue already exists», «this language already has a variant» and «a published variant cannot be deleted». «The variant no longer exists» (a delete or replacement from a stale tab, a publish of a deleted variant's preview — AC-10b) is a `NotFoundError`.
- IDs: UUIDv7 (`newId()`) for Issue and variant rows; public addresses use the issue key («2026-11», «2026-07-08»), never an id; Cover files are named by the variant id and a version, never by the uploaded file name.
- Admin UI strings in `src/app/admin/_lib/strings.ts` (Ukrainian only — admin-login §1 override).
- Tests: unit `*.test.ts` beside the code; integration `*.int.test.ts` on `createTestDb()`; sample pictures (10 MB, PNG 6 000 × 6 000, a phone photo stored sideways, a CMYK JPEG, a document renamed `.jpg`, an SVG) are test fixtures, processed by the real `sharp` — no network.

**Regulatory / external.**
- Data classification (spec §6.1): Covers and Issue numbers are internal (Admin area only) until the variant is published, public afterwards.
- Personal data: the uploaded picture may carry metadata (device, software, date, sometimes location). It is never kept: the copies carry none, the original is discarded right after processing, and nothing from it is logged.
- Security review: **required** (spec §6.1) — a new file-upload surface into the Admin area, and files served on the site's own address.

## 3. Context and scope

The Admin, the site's single owner, registers each new Issue of the paper (12–24 a year) and back-fills older ones, in Ukrainian and Russian, with a Cover picture exported from the issue PDF. The site keeps the Issue records in the managed database and two copies of each Cover on the VPS disk, and shows Readers nothing of them until article-search publishes a variant's articles; from then on cover-archive and article-search show the Cover and number. Anyone without a valid Admin session — a Visitor — is refused by every page and action of this feature, and anything they send is not kept.

<!-- brownfield: architecture map reflects 02dedb2 (pre-scaffold, greenfield-bootstrap), scanned directly — `auth` module, Admin guard (`src/app/admin/_lib/guard.ts`) and `AdminForm` are built (admin-login); `issues` has the issue key, language and Cover address helpers plus the archive / Issue page / public Cover read use cases over ports (cover-archive, in progress), no tables yet; `ingest` is an empty barrel; migrations 0000_init (pgvector) and 0001_create_admin_session; `COVERS_DIR` is in the env schema; no image library. Run `/sdd:survey` to refresh the map. -->

**External systems (in / out):**

| Actor or system | Type | Interaction |
|---|---|---|
| Admin | Person | Creates Issues and Language variants, uploads and replaces Covers, deletes unpublished variants, sees the list of Issues |
| Visitor | Person (refused) | Opens Admin Issue addresses or sends create, add, replace or delete without a valid Admin session — refused, nothing changes, no picture kept |
| Reader | Person | Sees a variant's Cover and number only after its articles are published (through cover-archive and article-search pages) |
| Managed PostgreSQL (Neon) | System (external) | Holds Issues, the numbers each Issue holds, Language variants with their Cover version and the publication marker |
| VPS host (nginx, disk, backup) | System (ours, outside the app) | nginx terminates TLS and limits upload size; the disk holds `COVERS_DIR`; a daily backup copies it (spec §8, §11) |

**C4 Context (L1):**

```mermaid
C4Context
    title issue-create — System Context

    Person(admin, "Admin", "Single owner: registers Issues, uploads and replaces Covers")
    Person_Ext(visitor, "Visitor", "Anyone reaching the Admin area without a valid Admin session")
    Person(reader, "Reader", "Uses the public site in Ukrainian or Russian")
    System(site, "ZSJ website", "Next.js app: Admin Issue pages and upload routes, public archive and Cover route")
    SystemDb_Ext(db, "Managed PostgreSQL", "Neon: Issues, held numbers, Language variants, Cover versions, publication marker")
    System_Ext(host, "VPS host", "nginx with TLS and upload limit, disk with COVERS_DIR, daily backup")

    Rel(admin, site, "Creates Issues, uploads Covers, deletes unpublished variants", "HTTPS")
    Rel(visitor, site, "Opens Admin addresses, sends uploads - refused", "HTTPS")
    Rel(reader, site, "Sees Covers of Published variants only", "HTTPS")
    Rel(host, site, "Forwards requests, provides the Cover disk", "HTTP, filesystem")
    Rel(site, db, "Writes and reads Issues and variants", "TLS")
```

## 4. Solution strategy

**Target surface: `web-frontend`.** Everything this feature adds is Admin-area UI served by the existing Next.js app: server-rendered pages for the list and the forms, three Admin route handlers that receive the Cover uploads, one server action for delete and an Admin-only Cover route for thumbnails of unpublished variants. They are called only by the site's own Admin pages, so no `backend-service` contract for outside clients is authored, and no command-line tool is needed. A single surface — inline, not an ADR.

**UI architecture (web-frontend):** server-rendered React Server Components, rendered per request (the guard reads the session cookie). The create, add-variant and replace-Cover forms are client components built on `AdminForm`: they hold the chosen pictures in the page (React state), check type, size and pixel size in the browser for quick feedback (the server stays the judge), and send with `fetch` to the upload routes, so a refusal never empties a chosen picture (AC-02, AC-03) — a plain form send cannot keep file fields, and the server may keep nothing before the Issue exists (ux-flows design input). `AdminForm` learns to treat an upload route's refusal (401) as `session_ended`; after signing in the fields come back and the pictures are chosen again (AC-13). The list opens the newest year and loads a closed year's Covers only when the Admin opens it (AC-07). The UI reuses the repo's foundation (Tailwind + shadcn/ui in `src/components/ui/`, tokens in `src/app/globals.css`); screen-level design — including whether the delete confirmation is a dialog or a page — belongs to `screens`.

**Top strategic choices (the seeds for ADRs):**

1. **The `issues` module owns the whole Issue lifecycle** ([ADR-0001](adr/0001-own-issues-and-covers-in-the-issues-module.md)) — tables, create / add / replace / delete / list use cases, Cover processing and the Cover store live beside the read side cover-archive already put there (issue key, language, Cover address, `CoverFiles`). Every Issue rule — key, uniqueness, «a published variant stays» — is in one module (quality goal 1); `ingest` stays for importing articles (article-search).
2. **Covers are version-named files on the VPS disk; the database says which version is live** ([ADR-0002](adr/0002-keep-covers-as-version-named-files-on-the-vps-disk.md)) — `COVERS_DIR/<variant id>/<version>-full.webp` and `-thumb.webp`. A write puts the new files down first (temporary file, then rename), then commits the variant's `cover_version`, then removes the old files; the database never points at a missing file, and a startup sweep removes files no row refers to. The public address stays per language, issue key and size, and its ETag is the version, so a replacement shows within the 60-second cache (cover-archive ADR-0002). Keeps the Neon free tier for text; the disk needs a daily backup (§11).
3. **Covers are processed by `sharp` inside the app process, one at a time** ([ADR-0003](adr/0003-process-covers-in-process-with-sharp-one-at-a-time.md)) — the header is read first (type by content, longer side), decoding streams with a 36-megapixel limit and the library cache off, and a process-wide queue lets only one Cover be processed at a time, so the worst allowed picture stays within the 1 GB server and the single CPU keeps serving public pages (quality goal 2).
4. **Readers get WebP copies of at most 1 600 and 560 pixels; the original is discarded** ([ADR-0004](adr/0004-deliver-covers-as-1600-and-560-pixel-webp-copies.md)) — turned upright, converted to sRGB, no metadata, quality stepped down until the full Cover is ≤ 300 KB and the thumbnail ≤ 60 KB. Closes spec §8 «what pixel sizes»; new sizes later mean re-uploading every Cover.
5. **Uploads go to Admin route handlers that check the session before reading the body** ([ADR-0005](adr/0005-receive-cover-uploads-in-route-handlers-that-check-the-session-first.md)) — create, add-variant and replace-Cover are route handlers whose first line is `return adminRoute(...)`, which checks the session; a refused request is answered without its body being read, and a body over 21 MB is refused from its declared length. Server actions keep their 1 MB limit; delete stays a server action. This answers the spec §6.1 abuse cases «forged upload» and «oversized picture» before any memory is spent (quality goal 2).
6. **Delete and publish are serialized by a lock on the variant row, and publish names the variant by its id** ([ADR-0006](adr/0006-serialize-delete-and-publish-by-locking-the-variant-row.md)) — delete, replace-Cover and article-search's publish each run in one transaction that first locks the variant row (`SELECT … FOR UPDATE`, so the other one waits). Delete after publish sees «published» and refuses (AC-10); publish after delete finds no variant with that id and refuses, even if the same year and number was created again (AC-10b). article-search does its slow work (reading the Word file, embeddings) before that final transaction.
7. **Uniqueness lives in the database** — inline (blast radius 1 of 3: one module, a day to change). Each Issue holds one row per number it holds (two for a double issue), unique by year and number, and each variant is unique by Issue and language; a double send, a resend after a slow answer or a second tab loses at the database and is answered «this Issue already exists», naming the Issue that holds the number (AC-04, AC-06). A cheap existence check before processing spares the Cover work in the common case; the constraint is the final word. Table shapes are `data-model`'s.

Each tactical decision in later sections should trace to one of these seeds. Tactical decisions that *contradict* a strategic choice are red flags — surface them in §11.

## 5. Building block view

The feature follows the repo's layered feature-module style (ADR-0004) and grows the `issues` module that cover-archive started. Pure rules go to `issues/domain`: the Issue draft (year 2002 to next year, one number 1–24 or two consecutive ones, at least one language), the Cover rules (accepted formats, 10 MB, longer side 600–6 000 pixels, output sizes and byte caps), the per-language state shown in the list, and the delete rule. Use cases in `issues/application` receive ports — the Issue store (transactions with row locks), the Cover processor, the Cover store, the article counts and a clock. `issues/infra` holds the Drizzle schema and repositories, the `sharp` processor behind a one-at-a-time queue, and the disk Cover store, which also implements cover-archive's `CoverFiles`. Thin adapters in `src/app/admin/` call only `@/modules/issues` and `@/modules/auth` through the Admin guard.

**Internal decomposition:**

```
src/modules/issues/
├── domain/        issue key, language, Cover address (exist, cover-archive); Issue draft rules; Cover input rules (JPEG | PNG | WebP by content, ≤ 10 MB, longer side 600–6 000 px) and output rules (WebP, ≤ 1 600 px / ≤ 300 KB, ≤ 560 px / ≤ 60 KB); variant state (no variant | no articles yet | published, N articles); delete rule (only with no published articles, the last variant takes the Issue)
├── application/   archive reads (exist); createIssue, addVariant, replaceCover, deleteVariant, listIssues; ports: IssueStore, CoverProcessor, CoverStore, ArticleCounts, Clock
├── infra/         schema.ts (issue, its held numbers, issue_variant incl. cover_version and published_at); Drizzle repositories (Admin writes and list, archive reads, publishedIn); sharp CoverProcessor with the one-at-a-time queue; disk CoverStore over COVERS_DIR (atomic version-named writes, removal, startup sweep); the CoverFiles adapter, which resolves (language, issue key) to the variant id and cover_version through the variant repository, then reads the disk store
└── index.ts       public API: use cases wired to infra, the issue-key helpers, the publish lock helper for article-search (ADR-0006)
src/app/admin/issues/
├── page.tsx                    SCR-01 list of Issues (guard first); the open year comes from the address
├── new/                        SCR-02 create form (client, on AdminForm)
├── [key]/[lang]/add/           SCR-03 add-variant form
├── [key]/[lang]/cover/         SCR-04 replace-Cover form
├── [key]/[lang]/delete/        SCR-05 confirmation + deleteVariant server action (presentation per screens)
└── upload route handlers       create, add-variant, replace-Cover: adminRoute() before the body, 21 MB cap (paths per `api`)
src/app/admin/covers/[variant]/[size]/route.ts   Admin-only Cover route for list thumbnails, also of unpublished variants (guarded, no-store)
src/app/admin/_components/admin-form.tsx         extended: an upload route's 401 counts as session_ended; chosen pictures stay in the page across refusals
src/instrumentation.ts          also runs the Cover store's startup sweep
src/shared/errors/index.ts      adds ConflictError (409)
```

**Contract with the neighbouring features** (input to cover-archive's tasks and to `/sdd:design article-search`; columns are `data-model`'s job):

| What | Rule |
|---|---|
| `issue`, its held numbers, `issue_variant` | Created by this feature's migrations; `issue_variant.published_at` starts NULL and is written only by article-search's publish, never cleared |
| Cover lookup (cover-archive) | The port's signature is unchanged: `CoverFiles.version` / `read` (language, issue key, size). Its adapter in `issues/infra` looks up the variant id and `cover_version` in the database, then reads `COVERS_DIR/<variant id>/<version>-<size>.webp`; `version()` returns `cover_version` (not the file's size and modification time), which becomes the ETag; the public address never changes on a replacement. Files are never overwritten in place (ADR-0002) |
| Publish (article-search) | One transaction that first locks the variant row by its id (`issues` exposes the helper); no row → refuse «the variant no longer exists» (AC-10b); else write the articles and `published_at`; slow work happens before this transaction (ADR-0006) |
| Preview (article-search) | Refers to the variant id, never to the issue key; a preview of a deleted variant is discarded or refused at publish (AC-09, AC-10b) |
| Upload of articles (article-search AC-17) | Accepted only for an existing variant, looked up through `@/modules/issues` |
| Article count in the list | `ArticleCounts` port; article-search wires its implementation. Until then every variant shows «no articles yet» |

**C4 Container (L2):**

```mermaid
C4Container
    title issue-create — Containers

    Person(admin, "Admin", "Registers Issues, uploads and replaces Covers")
    Person_Ext(visitor, "Visitor", "No valid Admin session")
    Person(reader, "Reader", "Public site")

    Container_Boundary(site, "ZSJ website - one Next.js process on the VPS") {
        Container(adminUi, "Admin Issue pages and upload routes", "Next.js App Router, React Server Components, route handlers, server action", "web-frontend: list, create, add-variant, replace-Cover and delete, Admin Cover route, guard first everywhere")
        Container(authMod, "auth module", "TypeScript", "Admin session check, same-origin check")
        Container(issuesMod, "issues module", "TypeScript, domain / application / infra, sharp", "Issue rules, Cover processing one at a time, Cover store, archive reads, publish lock")
        Container(publicUi, "Public pages and Cover route", "Next.js, cover-archive and article-search", "Show Published variants only")
        ContainerDb(coversDisk, "Cover store", "VPS disk, COVERS_DIR", "Full Cover and thumbnail per variant, named by variant id and version")
    }

    ContainerDb(db, "Main DB", "Managed PostgreSQL (Neon)", "issue, held numbers, issue_variant with cover_version and published_at")
    System_Ext(host, "VPS host", "nginx TLS and upload limit, daily backup of COVERS_DIR")

    Rel(admin, adminUi, "Uses the list and forms, sends Covers", "HTTPS via nginx")
    Rel(visitor, adminUi, "Opens addresses, sends uploads - refused", "HTTPS via nginx")
    Rel(reader, publicUi, "Browses, loads Covers", "HTTPS via nginx")
    Rel(adminUi, authMod, "Requires an Admin session first", "in-process")
    Rel(adminUi, issuesMod, "Calls Admin use cases", "in-process")
    Rel(publicUi, issuesMod, "Reads Published variants and Cover files", "in-process")
    Rel(issuesMod, db, "Writes and reads Issues and variants, locks variant rows", "Drizzle over TLS")
    Rel(issuesMod, coversDisk, "Writes, reads and removes Cover copies", "filesystem")
    Rel(host, adminUi, "Forwards requests up to 21 MB on upload routes", "HTTP")
    Rel(host, coversDisk, "Backs up daily", "filesystem")
```

## 6. Runtime view

**Critical flow 1: create an Issue** (AC-01, AC-02, AC-03, AC-04, AC-12, AC-13)

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Admin Issue pages and upload routes
    participant Auth as auth module
    participant Issues as issues module
    participant DB as Main DB
    participant Disk as Cover store
    Admin->>UI: sends the create form (year, number, languages, a Cover per language)
    UI->>Auth: require Admin action (cookie, origin)
    alt no valid session, or a request from another site
        Auth-->>UI: refused
        UI-->>Admin: session ended - body never read, nothing kept, fields saved in the tab, sign-in, form refilled, Covers chosen again
    else valid session
        UI->>UI: refuses a declared body over 21 MB before reading it
        UI->>Issues: create Issue (fields, pictures)
        Issues->>Issues: checks the fields and reads each picture header (type by content, size, longer side)
        alt a field or a picture breaks its rule
            Issues-->>UI: every wrong field and every rejected picture with its reason
            UI-->>Admin: shows them all, the form and the good pictures stay in the page
        else everything valid
            Issues->>DB: is any of these numbers already held this year
            alt held
                Issues-->>UI: conflict, held by Issue 2026-07-08
                UI-->>Admin: this Issue already exists, offers to open it
            else free
                Issues->>Issues: processes each Cover in the one-at-a-time queue (upright, sRGB, no metadata, WebP 1600 and 560)
                Issues->>Disk: writes the copies under new variant ids and versions
                Issues->>DB: one transaction - inserts the Issue, its held numbers and its variants with their Cover versions
                alt a number was taken meanwhile, e.g. by a double send
                    DB-->>Issues: unique violation
                    Issues->>Disk: removes the copies just written
                    Issues-->>UI: conflict, held by that Issue
                    UI-->>Admin: this Issue already exists
                else inserted
                    DB-->>Issues: ok
                    Issues-->>UI: created
                    UI-->>Admin: list at the new Issue, each variant with its Cover and no articles yet
                end
            end
        end
    end
```

**Critical flow 2: delete an unpublished variant, racing a publish** (AC-09, AC-10, AC-10b)

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Admin Issue pages and upload routes
    participant Issues as issues module
    participant DB as Main DB
    participant Disk as Cover store
    participant Pub as article-search publish
    Admin->>UI: confirms deleting the uk variant of 2026-12
    UI->>UI: require Admin action (guard)
    UI->>Issues: delete variant (variant id, whether the Admin confirmed deleting the whole Issue)
    Issues->>DB: begins, locks the Issue row, then the variant row by id
    opt a publish of this variant holds the lock
        Note over DB: waits until the publish transaction ends
    end
    alt the variant is published
        Issues->>DB: rolls back
        Issues-->>UI: conflict, a published variant cannot be deleted
        UI-->>Admin: refusal - Readers' links must keep working, nothing changed
    else another tab added or deleted a variant, so the confirmed question no longer holds
        Issues->>DB: rolls back
        Issues-->>UI: conflict, the Issue changed meanwhile
        UI-->>Admin: same page - nothing deleted, the current question asked again
    else the variant is already gone, e.g. deleted in another tab
        Issues-->>UI: not found
        UI-->>Admin: list - the variant no longer exists
    else unpublished
        Issues->>DB: deletes the variant, and the Issue with its held numbers when it was the last variant, commits
        Issues->>Disk: removes the variant's Cover copies
        Issues-->>UI: deleted
        UI-->>Admin: list - the Issue gone, or only that variant gone
    end
    Admin->>Pub: later publishes a preview made for that variant id
    Pub->>DB: begins, locks the variant row by id
    DB-->>Pub: no such variant
    Pub-->>Admin: refused, the variant no longer exists - no article becomes public
```

**Critical flow 3: replace a Cover** (AC-03, AC-08)

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Admin Issue pages and upload routes
    participant Issues as issues module
    participant DB as Main DB
    participant Disk as Cover store
    Admin->>UI: sends a new picture for the ru variant of 2026-11
    UI->>UI: require Admin action, then a body of at most 21 MB
    UI->>Issues: replace Cover (variant id, picture)
    Issues->>Issues: reads the header, checks type, size and longer side
    alt the picture breaks a rule
        Issues-->>UI: the reason
        UI-->>Admin: the reason, the current Cover stays
    else valid
        Issues->>Issues: processes the picture in the one-at-a-time queue
        Issues->>Disk: writes the copies under a new version
        Issues->>DB: locks the variant row, sets its cover version, commits
        alt the variant was deleted meanwhile
            Issues->>Disk: removes the new copies
            Issues-->>UI: not found, the variant no longer exists
            UI-->>Admin: list without that variant
        else updated
            Issues->>Disk: removes the old version's copies
            Issues-->>UI: replaced
            UI-->>Admin: list with the new thumbnail, state and articles unchanged
            Note over Disk: the public Cover route now answers the new version with a new ETag - Readers see it within 60 s
        end
    end
```

### Critical flow 4: add the other Language variant (AC-03, AC-05, AC-06)

Generic participants (sequences stage): `<user>` is the Admin, `<ui>` the Admin Issue pages, `<service>` the owning building block, two `<data-store>`s — the records and the Cover files. Screens per [ux-flows.md](ux-flows.md) Flow US-02 (SCR-01, SCR-03, SCR-04).

```mermaid
sequenceDiagram
    autonumber
    actor A as #lt;user#gt; Admin
    participant U as #lt;ui#gt;
    participant S as #lt;service#gt;
    participant D as #lt;data-store#gt; records
    participant F as #lt;data-store#gt; Cover files

    Note over A,U: Precondition: Admin signed in, Issue 2026-11 has only its ru variant, the list shows uk as no variant (SCR-01)
    A->>U: chooses add variant for uk and picks a Cover (SCR-03)
    U->>U: checks type, size and pixel size in the browser for quick feedback
    U->>S: sends add variant (issue key, language, picture)
    S->>S: checks the Admin session before reading the body (Cross-cutting flow)
    S->>S: reads the picture header (type by content, size, longer side)
    alt the picture breaks a Cover rule
        S-->>U: rejected with its reason
        U-->>A: shows the reason, nothing added, the form and the picture stay
    else the picture is valid
        S->>D: finds the Issue and whether this language already has a variant
        D-->>S: Issue and its variants
        alt the Issue no longer exists, e.g. deleted in another tab
            S-->>U: not found
            U-->>A: list - the Issue no longer exists
        else the language already has a variant
            S-->>U: conflict, an Issue has one variant per language
            U-->>A: explains and offers to replace that variant's Cover (SCR-04)
        else the language is free
            S->>S: processes the Cover in the one-at-a-time queue (upright, sRGB, no metadata, full and thumbnail)
            S->>F: writes both copies under a new variant id and version
            Note over S,F: persists Cover copies (variant id, version)
            S->>D: inserts the variant with its Cover version, unpublished
            Note over S,D: persists Language variant (unique by Issue and language) with its Cover version
            alt the same language was added meanwhile, e.g. a double send
                D-->>S: unique violation
                S->>F: removes the copies just written
                S-->>U: conflict, an Issue has one variant per language
                U-->>A: explains and offers to replace that variant's Cover (SCR-04)
            else inserted
                D-->>S: ok
                S-->>U: added
                U-->>A: list at the Issue - both variants, ru unchanged, uk no articles yet
            end
        end
    end
    Note over A,F: Postcondition: at most one variant per language, the other variant unchanged, Readers see nothing of the new one until its articles are published
```

### Critical flow 5: see the list of Issues (AC-07)

Read-only. Screens per [ux-flows.md](ux-flows.md) Flow US-03 (SCR-07, SCR-01). The thumbnails of unpublished variants come through the guarded Admin Cover address, never the public one.

```mermaid
sequenceDiagram
    autonumber
    actor A as #lt;user#gt; Admin
    participant U as #lt;ui#gt;
    participant S as #lt;service#gt;
    participant D as #lt;data-store#gt; records
    participant F as #lt;data-store#gt; Cover files

    Note over A,U: Precondition: Admin signed in (a Visitor is stopped first, Cross-cutting flow)
    A->>U: opens the list of Issues from the start page (SCR-07 to SCR-01)
    U->>S: lists Issues for the open year (the newest, or the one named in the address)
    S->>D: reads the year headings and every Issue of the open year with its variants, Cover versions and publication markers
    Note over S,D: reads Issues by year, ordered by higher held number - informs data-model indexes
    D-->>S: years and the open year's Issues
    S->>S: asks article counts for published variants (none until article-search wires them)
    alt no Issues at all
        S-->>U: empty list
        U-->>A: no Issues yet, with create an Issue (SCR-02)
    else Issues exist
        S->>S: orders by higher number, newest first, and gives each language its state - no variant, no articles yet, or published with N articles
        S-->>U: year headings and the open year's rows
        U-->>A: newest year open, every other year closed with its Covers not loaded, actions per state (published - no delete)
        loop each thumbnail of the open year
            U->>S: asks the Admin Cover thumbnail (variant id, version), guarded and never cached
            S->>F: reads the thumbnail copy
            F-->>S: picture
            S-->>U: thumbnail
        end
        opt the Admin opens a closed year
            A->>U: opens year 2019
            U->>S: lists Issues for 2019
            S->>D: reads that year's Issues with their variants
            D-->>S: rows
            S-->>U: rows, then its thumbnails load the same way
            U-->>A: 2019 open with its Covers
        end
    end
    Note over A,F: Postcondition: nothing changes - an open preview of a variant's articles does not change its state in the list
```

### Critical flow 6: Readers see only Published variants (AC-08, AC-11)

Cross-context: the public pages and the public Cover address belong to cover-archive and article-search ([ux-flows.md](ux-flows.md) SCR-09, SCR-10); this flow shows what they guarantee for the records this feature writes. Publishing itself is article-search's flow.

```mermaid
sequenceDiagram
    autonumber
    actor R as #lt;user#gt; Reader
    participant U as #lt;ui#gt; public pages
    participant S as #lt;service#gt;
    participant D as #lt;data-store#gt; records
    participant F as #lt;data-store#gt; Cover files

    Note over R,U: Precondition: Issue 2026-12 has a uk variant with its Cover, none of its articles published
    R->>U: browses the uk archive or searches
    U->>S: lists Published variants in uk
    S->>D: reads variants published in uk only
    Note over S,D: reads Published variants by language and year - informs data-model indexes
    D-->>S: Published variants only
    S-->>U: archive without 2026-12
    U-->>R: no tile, no Cover and no number of 2026-12
    R->>U: opens an address of 2026-12 - its Issue page or its Cover picture
    U->>S: finds the uk variant of 2026-12 if it is published
    S->>D: reads it under the published condition
    alt not published, or no uk variant at all
        D-->>S: nothing
        S-->>U: not found
        U-->>R: page not found (SCR-10) - the same answer either way, nothing about the other language
    else published
        D-->>S: the variant with its Cover version
        S->>F: reads the copy of that version
        F-->>S: picture
        S-->>U: page or Cover, the version as ETag, cached at most 60 s
        U-->>R: the Cover and number together with its articles
        opt the Admin replaced the Cover meanwhile
            U->>S: revalidates the Cover with the old ETag, at most 60 s later
            S->>D: reads the current Cover version
            D-->>S: the new version
            S->>F: reads the new copy
            F-->>S: picture
            S-->>U: the new picture with a new ETag at the same address
            U-->>R: the new Cover everywhere it appears, the articles and their addresses unchanged
        end
    end
    Note over R,F: Postcondition: an unpublished variant shows nowhere on the public site, and one published variant reveals nothing about the other language
```

### Cross-cutting: no valid Admin session (AC-12, AC-13)

Applies to all five Admin actions of this feature — the list (and its Admin Cover thumbnails), create, add a variant, replace a Cover, delete. Flow 1 shows the same refusal inside create; this flow shows it once for every action. Screens per [ux-flows.md](ux-flows.md) SCR-08.

```mermaid
sequenceDiagram
    autonumber
    actor V as #lt;user#gt; Visitor, or Admin whose session ended
    participant U as #lt;ui#gt;
    participant S as #lt;service#gt;
    participant D as #lt;data-store#gt; records
    participant F as #lt;data-store#gt; Cover files

    Note over V,U: Precondition: no valid Admin session - never signed in, signed out, or expired while a form was open or being sent
    alt opens the list, a form or an Admin Cover thumbnail
        V->>U: opens the Admin address
        U->>S: requires an Admin session first
        S->>D: looks up the session from the cookie
        D-->>S: none valid
        S-->>U: refused
        U-->>V: sign-in page (SCR-08) - no Admin data shown
    else sends create, add a variant or replace a Cover
        V->>U: sends the form with its pictures
        U->>S: upload request
        S->>D: looks up the session and checks the request comes from the site itself - before reading the body
        D-->>S: none valid
        S-->>U: session ended - the body is never read
        Note over S,F: nothing written to either store, no picture kept anywhere
        U->>U: keeps the typed fields in the tab, drops the chosen pictures
        U-->>V: sign-in page (SCR-08)
        opt it was the Admin and the password is correct
            V->>U: signs in again
            U-->>V: the same form refilled - year, number and languages as entered, Covers to be chosen again
        end
    else confirms a delete
        V->>U: sends the delete confirmation
        U->>S: delete request
        S->>D: looks up the session first
        D-->>S: none valid
        S-->>U: refused
        U-->>V: sign-in page (SCR-08) - nothing deleted
    end
    Note over V,F: Postcondition: nothing created, changed or deleted, and no file from the request kept
```

### Coverage (sequences, 2026-11-29)

| User story | Flow(s) |
|---|---|
| US-01 Create an Issue | Flow 1, Cross-cutting |
| US-02 Add the other variant later | Flow 4, Cross-cutting |
| US-03 See all Issues and their state | Flow 5, Cross-cutting |
| US-04 Replace a Cover | Flow 3, Flow 6 (what Readers see), Cross-cutting |
| US-05 Delete a mistaken variant or Issue | Flow 2, Cross-cutting |
| US-06 See only finished variants | Flow 6 |

| AC | Where it is shown |
|---|---|
| AC-01 | Flow 1 — inserted branch |
| AC-02 | Flow 1 — «a field or a picture breaks its rule» |
| AC-03 | Flow 1, Flow 3, Flow 4 — the picture-rule branches |
| AC-04 | Flow 1 — «held» and «a number was taken meanwhile» |
| AC-05 | Flow 4 — inserted branch |
| AC-06 | Flow 4 — «the language already has a variant» and the unique-violation branch |
| AC-07 | Flow 5 |
| AC-08 | Flow 3 (the Admin's side), Flow 6 — «the Admin replaced the Cover meanwhile» |
| AC-09 | Flow 2 — unpublished branch |
| AC-10 | Flow 2 — «the variant is published» and the lock wait |
| AC-10b | Flow 2 — the later publish of a deleted variant's preview |
| AC-11 | Flow 6 |
| AC-12 | Cross-cutting (all five actions), Flow 1 — refused branch |
| AC-13 | Cross-cutting — upload branch, Flow 1 — refused branch |

No AC is non-runtime. Flows 1–3 predate this stage and name concrete building blocks; flows 4–6 and Cross-cutting use the generic participants — they are left as written (additive only).

**Hints for `data-model`** (from the persist and read notes): held numbers unique by year and number (Flow 1); a variant unique by Issue and language, carrying its Cover version and publication marker (Flows 1, 4); the list reads Issues by year, ordered by the higher held number (Flow 5); public pages read Published variants by language and year, and look a variant up by language and issue key (Flow 6); delete, replace and publish lock the variant row by id (Flows 2, 3).

**Flagged for `design` (not decided here):**
- Flow 4 answers «the Issue no longer exists» (deleted in another tab) as «not found» — the spec names no AC for it; it follows §2's `NotFoundError` convention, mirrored from Flow 3.
- The Admin Cover thumbnail with a missing file (Flow 5) is not drawn — the startup sweep and the post-deploy check (§7) make it rare; `screens` may give it a placeholder state.

## 7. Deployment view

No new deployment unit: the Admin pages, the upload routes and the Cover processing run in the one Next.js process (standalone build, systemd) behind nginx on the VPS of roadmap step 6, with the managed PostgreSQL and the `COVERS_DIR` directory that cover-archive already reads. Four deploy inputs come from this feature: the standalone bundle must carry `sharp`'s linux-x64 binary (CI builds on linux); nginx allows request bodies up to 21 MB on the three upload routes only and keeps a 1 MB limit elsewhere; `COVERS_DIR` sits outside the deploy directory, owned and readable only by the app's system user, and is backed up at least once a day (open question, §11); and after every deploy a check confirms that every Published variant's Cover files exist (spec §6 Cover durability). No new configuration variable.

**Monitoring:**
- Application log (journald), one line per event, no file names and no picture metadata: `issues.issue.created` / `issues.variant.added` / `issues.variant.deleted` (issue key, language), `issues.cover.processed` (milliseconds, input bytes, output bytes of both copies), `issues.cover.rejected` (reason), `issues.cover.sweep` (files removed at startup).
- Response time of the upload routes and the list from nginx's access log (`$request_time`) — the «server timing on the VPS» of spec §6, checked in the first week after launch.
- The uptime check of the Admin area (the sign-in page) for the 99% monthly target, set up with the deploy; the process's memory (systemd `MemoryCurrent`) watched while the worst allowed Cover is processed before launch.

**Scaling thresholds:**
- Comfortable as designed at the spec's scale: ~600 Issues, ~1 200 variants, ~2 400 Cover files, under 0.5 GB on disk; the list reads all Issues of the open year plus the year headings in one query.
- If processing p95 exceeds 5 s on the VPS, or memory during the worst Cover makes the process the out-of-memory candidate, move processing to a child process (ADR-0003 option 2).
- If the magazines (separate Publications, spec §3) are added and `COVERS_DIR` approaches 1 GB, revisit the backup and the disk size with the VPS tariff.

## 8. Crosscutting concepts

| Concept | Convention | Where defined |
|---|---|---|
| Authorization | Every Admin Issue page calls `requireAdminPage` first; every upload route returns through `adminRoute()`, which checks the session before the body is read and refuses with `refuseRoute()`; the delete server action returns through `adminAction()` and the Admin Cover route through `adminRoute()`; the structural test covers every new file | admin-login ADR-0002, [ADR-0005](adr/0005-receive-cover-uploads-in-route-handlers-that-check-the-session-first.md) |
| Upload input | The declared body length is checked (≤ 21 MB) before reading; the picture type is judged by its content, the file name is ignored; limits 10 MB, longer side 600–6 000 px, 36 megapixels; all field and picture errors are collected and returned together; nothing is written before every check passes | here, ADR-0003, ADR-0005 |
| Image output | WebP, sRGB, upright, no metadata; full Cover ≤ 1 600 px and ≤ 300 KB, thumbnail ≤ 560 px and ≤ 60 KB; the original never touches the disk | [ADR-0004](adr/0004-deliver-covers-as-1600-and-560-pixel-webp-copies.md) |
| File storage | `COVERS_DIR/<variant id>/<version>-<size>.webp`; new files written as a temporary file and renamed; the database's `cover_version` decides which files are live; old and orphaned files removed after commit and by the startup sweep | [ADR-0002](adr/0002-keep-covers-as-version-named-files-on-the-vps-disk.md) |
| Consistency / concurrency | Held numbers unique per year and variants unique per Issue and language, in the database; delete, replace-Cover and publish lock the variant row first; publish refers to the variant id; Cover processing one at a time per process | [ADR-0006](adr/0006-serialize-delete-and-publish-by-locking-the-variant-row.md), here §4 choice 7 |
| Visibility | Unchanged: only Published variants reach public pages and the public Cover route (`publishedIn`); the Admin sees unpublished Covers only through the guarded Admin Cover route | cover-archive ADR-0002 |
| Error handling | `ValidationError`, `NotFoundError` (also «the variant no longer exists»), `UnauthorizedError` and the new `ConflictError` (409: Issue exists, language already has a variant, published variant cannot be deleted); upload routes answer a typed result — wrong fields with their rules, each rejected picture with its reason, the conflicting issue key — never a stack trace or a raw database error | CLAUDE.md, here |
| ID strategy | UUIDv7 rows; the issue key in public and Admin page addresses; the variant id only in internal references, the Admin Cover route and file paths | CLAUDE.md |
| Internationalisation | Admin strings in `src/app/admin/_lib/strings.ts`, Ukrainian only; «№11, 2026» / «№7–8, 2026» from `formatIssueLabel`, shared with the archive | admin-login §1 override |
| Session-expired forms | `AdminForm` keeps the typed fields in the tab's `sessionStorage` and refills them after sign-in; chosen pictures stay in the page across a refusal but are chosen again after signing in (AC-13); a route's 401 counts as `session_ended` | admin-login §4 choice 3 |
| Caching | Admin responses `no-store` (`next.config.ts`); public Covers `max-age=60` with the Cover version as ETag | cover-archive ADR-0002 |
| Logging | journald events listed in §7; never the uploaded file name, its metadata or the picture bytes | here |

## 9. Architecture decisions

| # | Title | Status | Section |
|---|---|---|---|
| 0001 | Own Issues, Language variants and Covers in the `issues` module | Accepted | §4 |
| 0002 | Keep Covers as version-named files on the VPS disk | Accepted | §4 |
| 0003 | Process Covers in the app process with sharp, one at a time | Accepted | §4 |
| 0004 | Deliver Covers as WebP copies of 1 600 and 560 pixels and discard the original | Accepted | §4 |
| 0005 | Receive Cover uploads in Admin route handlers that check the session before reading the body | Accepted | §4 |
| 0006 | Serialize delete and publish by locking the variant row, and publish by variant id | Accepted | §4 |

ADR files live under `docs/features/issue-create/adr/NNNN-<title>.md`.

## 10. Quality requirements

**QG-1. A correct, unique catalogue**
- **When:** the Admin creates Issue №11 of 2026 twice in a row or resends it after a slow response; creates №7 or №8 of 2026 while №7–8 exists (and the other way round); adds a second Russian variant from a stale tab; deletes a variant whose articles are published or are being published; publishes a preview of a deleted variant after the same year and number was created again (AC-04, AC-06, AC-10, AC-10b).
- **Then:** exactly one Issue №11 of 2026 exists and the second send is told it already exists; №7 is refused naming №7–8; an Issue has one variant per language; a variant with published articles is never deleted; no article of the stale preview becomes public.
- **How verify:** integration tests on PGlite — create the same key twice (sequentially and with `Promise.all`), overlapping single and double issues in both orders, a second variant of one language, delete-then-publish and publish-then-delete with the publish lock helper, publish by an old variant id after recreating the key. The waiting itself (two connections, `FOR UPDATE`) is checked once by hand against a real PostgreSQL database before launch (§11).

**QG-2. Safe Cover processing on the 1 GB server**
- **When:** the Admin uploads the worst allowed Cover — a PNG of 6 000 × 6 000 pixels, up to 10 MB — or a phone photo stored sideways, or a CMYK JPEG; or a Visitor sends a picture without an Admin session.
- **Then:** public pages keep their own targets (article page p95 ≤ 500 ms, article-search §6) and the app never restarts or runs out of memory on the 1 GB server; Readers get ≤ 300 KB for the full Cover and ≤ 60 KB for a thumbnail, with no picture metadata, looking as the original does in a picture viewer (turned per its metadata, CMYK and other profiles converted to sRGB); the uploaded original is not kept, so the whole archive since 2002 stays under 0.5 GB of Covers; 0 Covers lost across deploys — after every deploy 100% of published variants' Covers open — with a backup at least once a day (at most 24 h of Cover changes lost on a server failure); a Visitor's picture is kept nowhere.
- **How verify:** tests on the sample pictures, including a phone photo stored sideways and a CMYK JPEG (byte caps, pixel sizes, no metadata, orientation, sRGB); an integration test that an upload without a session leaves `COVERS_DIR` and the database unchanged; timed on the VPS while the worst allowed Cover is processed, with public pages under load and the process memory watched; the post-deploy smoke check; the backup restore tested once before launch.

**QG-3. A quick Admin workflow**
- **When:** the Admin creates an Issue or adds a variant with a Cover up to 10 MB; opens the list of Issues; replaces the Cover of a published variant.
- **Then:** ≤ 5 s p95 from sending to the Issue shown in the list; ≤ 1 s p95 from opening the list to the newest year shown with its Covers, with 600 Issues (every issue since 2002); ≤ 1 min until Readers see the new Cover (AC-08).
- **How verify:** timed in the integration environment on a 10 MB sample picture, and server timing on the VPS at launch; timed in the browser on the integration environment with 600 Issues, and server timing on the VPS; a test that after a replacement the public Cover route returns the new bytes with `max-age` ≤ 60 (cover-archive ADR-0002) and a new ETag, plus a manual check on the VPS.

The Admin area's availability target — 99% monthly — is verified by the uptime check on the VPS (§7).

## 11. Risks and technical debt

| Risk / debt | Severity | Mitigation | Owner |
|---|---|---|---|
| Covers live on one disk and the originals are not kept — losing the VPS without a backup loses every Cover | High | Daily backup of `COVERS_DIR` (row below), post-deploy smoke check, backup restore tested before launch | Pavlo |
| Open architectural decision: how `COVERS_DIR` is backed up at least once a day | Open question | Resolve before roadmap step 6 (deploy), together with D2; default from spec §8: the VPS provider's daily snapshots, if the chosen tariff has them | Pavlo |
| `sharp`'s native binary missing from the standalone bundle, or built for the wrong platform — every upload fails on the VPS | Medium | CI builds on linux-x64; a build step checks the bundle contains the linux `sharp` binary; an upload in the post-deploy smoke check | Pavlo |
| A crafted or huge picture exhausts memory in the app process despite the limits (a decoder bug, a decompression bomb) | Medium | Header read before decoding, 36-megapixel and 10 MB limits, one Cover at a time, library cache off; keep `sharp` updated; ADR-0003 option 2 if it shows | Pavlo |
| The row-lock wait between delete and publish cannot be exercised on PGlite (one connection) | Medium | Both orderings tested on PGlite; one manual concurrent check against a real PostgreSQL database (a Neon branch) before launch | Pavlo |
| article-search may not honour the contract — publish by variant id in one locked transaction, slow work before it, preview keyed by variant id | Medium | §5 contract table and ADR-0006 are inputs to `/sdd:design article-search`; its review checks AC-10 and AC-10b | Pavlo |
| cover-archive planned its Cover file reader on fixed paths overwritten in place, with an ETag from the file's size and modification time (its sad.md Flow 7, task `cover-file-reader`) — that no longer matches the version-named files of ADR-0002 | Medium | cover-archive's `CoverFiles` implementation is the database-backed adapter of §5 (same port signature); update its Flow 7 and the `cover-file-reader` task before that task is built | Pavlo |
| Orphan Cover files after a crash between the disk write and the commit, or after a delete | Low | Version-named files never overwrite live ones; the startup sweep removes files no row refers to and logs the count | Pavlo |
| `AdminForm` today understands only server-action results; the upload routes' 401 and keeping pictures in the page are new shared behaviour | Low | Extend `AdminForm` with unit tests; the structural guard test covers the new route files | Pavlo |
| The architecture map is stale: it reflects `02dedb2`, gives `ingest` the Issue creation and Cover store, and describes an Issue as «number, date, language, cover» | Low | Run `/sdd:survey` after this design; CLAUDE.md §Storage is updated now (§1 override) | Pavlo |
| A wrong year or number noticed only after publishing needs a developer (spec §3 accepted risk) | Low | Delete and recreate while unpublished; KPI target 0 in the first 6 months (spec §7) | Pavlo |

**Accepted debt (acceptable in v1, plan to fix later):**
- Covers are processed inside the app process, protected by limits and a one-at-a-time queue rather than isolation (ADR-0003).
- An upload body (≤ 21 MB) is held in memory once while it is parsed; no streaming upload.
- The list shows no article counts until article-search wires `ArticleCounts`.

## 12. Glossary

| Term | Meaning |
|---|---|
| Admin | The single owner of the site who signs in with the Admin password and adds Issues (CONTEXT) |
| Admin area | Every page and action meant for the Admin, Ukrainian only, outside the public language versions (CONTEXT) |
| Admin session | The state of being signed in to the Admin area in one browser (CONTEXT) |
| Visitor | Anyone reaching the Admin area without a valid Admin session (CONTEXT) |
| Reader | Anyone using the public site without signing in (CONTEXT) |
| Issue | One regular release of a Publication, identified by its year and its number(s) within that year; a double issue holds two consecutive numbers; up to two Language variants (CONTEXT) |
| Language variant | The Ukrainian or Russian version of an Issue, with its own Cover (CONTEXT) |
| Cover | The image of the front page of one Language variant, uploaded as a picture (CONTEXT); kept only as a full Cover and a thumbnail |
| Published variant | A Language variant whose articles the Admin has published; the only kind Readers see (CONTEXT) |
| Publication | The newspaper, or one of the two magazines added later; an Issue's numbering runs within it (CONTEXT) |
| Issue key | The readable address part naming an Issue: year and two-digit number(s), «2026-11», «2026-07-08» (proposed for CONTEXT, also by cover-archive) |
| Held number | One number of one year that an Issue occupies — one for a single issue, two for a double issue; no two Issues hold the same one (internal) |
| Full Cover / thumbnail | The two copies of a Cover the site makes and serves: WebP, at most 1 600 and 560 pixels on the longer side (internal, ADR-0004) |
| Cover version | The token naming the live copies of a variant's Cover; changes on every replacement and serves as the public ETag (internal, ADR-0002) |
