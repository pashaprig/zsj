---
status: Draft
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-12-04"
feature_size: "L"
target_surfaces: [web-frontend]  # set in §4 — subset of: backend-service | web-frontend | mobile-app | desktop-app | cli | worker | library-sdk. Read (never re-derived) by api/sequences/tasks/plan-tests/review → _shared/surfaces.md
---

# Software Architecture Document — article-search

> **Upstream:** [spec.md](spec.md) · [ux-flows.md](ux-flows.md) · [CONTEXT (feature)](CONTEXT.md) · [CONTEXT (project)](../../../CONTEXT.md) · [architecture map](../../architecture-map.md) · project ADRs [0001](../../adr/0001-use-nextjs-typescript-single-app.md), [0002](../../adr/0002-use-managed-postgres-with-pgvector.md), [0003](../../adr/0003-use-external-embeddings-api-behind-port.md), [0004](../../adr/0004-organize-code-as-feature-modules.md), [0006](../../adr/0006-ukrainian-at-root-russian-under-ru.md) · neighbour SADs [cover-archive](../cover-archive/sad.md), [issue-create](../issue-create/sad.md), [admin-login](../admin-login/sad.md).

## 1. Introduction and goals

**Intent.** A Reader asks the newspaper a question in their own words («як знизити тиск без ліків») on the Ukrainian or the Russian version of the site and gets up to ten of the paper's own articles — title, the best-matching Excerpt, the variant's Cover, issue number and year — or an honest «nothing found» that points to the Archive; on the Ukrainian version, Russian-variant articles are offered under a notice when nothing Ukrainian matches. Each article has one permanent, readable, search-engine-visible address with its full text, «More from this issue», «Similar articles» (by shared Tags), the Subscribe call and the offer to order the whole issue by phone. The Admin uploads the Word file of one Language variant; the site proposes the split into articles, the Admin corrects it, tags every article, checks its search-engine title and description, and publishes the whole variant in one step — or replaces an already published variant's articles without breaking the addresses Readers have shared. The feature adds public pages and Admin pages to the existing Next.js app, fills the `search` and `ingest` modules and extends `issues`.

**Top quality goals (1-liners; full scenarios in §10):**

1. **Honest, fast search** — ≥ 16 of 20 owner test questions have a relevant article among the first 3 results; search p95 ≤ 1.5 s; weak matches are cut, never shown as filler.
2. **All-or-nothing publishing and permanent addresses** — a publish or a replacement either completes entirely or changes nothing Readers see; a preview is never visible to Readers; every address ever published leads to its article (or, once removed, to «page not found») and is never given to another article.
3. **Public search neither leaks nor overspends** — the question is recorded nowhere (data, cache, logs); ≤ 20 searches per minute per address and a monthly search limit (default 50 000) keep spend within the owner's budget; when search fails or the limit is reached, only the search page is affected.
4. **Admin work stays light on a small server** — a preview within 30 s of uploading a Word file up to 10 MB, a publish of ≈ 80 articles within 2 min, without slowing public pages; the article page stays at p95 ≤ 500 ms.

Availability is inherited from all public pages: 99% monthly.

**Stakeholders.**

| Role | Interest | Sign-off owner? |
|---|---|---|
| Reader | Searches in their own words on the Ukrainian or Russian version, reads full articles, keeps reading the paper, shares addresses, follows the Subscribe call or orders the issue by phone | No |
| Admin | Turns a Language variant's Word file into published, tagged, searchable articles in one sitting, corrects the split, replaces a published variant after a fix. As the site's single owner (Pavlo), also approves this SAD, sets the search limits and the paid-service budget, and builds the feature | Yes |

The project has exactly these two roles (CONTEXT glossary); there is no separate Tech Lead or Security Lead.

## 2. Constraints

**Technical.**
- TypeScript (strict) on Node.js ≥ 22 ([ADR-0001](../../adr/0001-use-nextjs-typescript-single-app.md)).
- Next.js 16.4 App Router with `output: 'standalone'`, React 19.3, next-intl 4.16 (`uk` at the root, `ru` under `/ru`, no locale detection — [ADR-0006](../../adr/0006-ukrainian-at-root-russian-under-ru.md)); Tailwind CSS 4.3 + shadcn/ui.
- Managed PostgreSQL + pgvector (Neon) through Drizzle ORM 0.45 / drizzle-kit 0.31 ([ADR-0002](../../adr/0002-use-managed-postgres-with-pgvector.md)); integration tests on PGlite 0.6 with `@electric-sql/pglite-pgvector` 0.1.
- Embeddings come from an external multilingual API behind the `Embedder` port in `src/shared/embeddings` ([ADR-0003](../../adr/0003-use-external-embeddings-api-behind-port.md)); the port, `EMBEDDINGS_API_KEY` and the test fake (`tests/helpers/fake-embedder.ts`) exist, no provider adapter does yet.
- One Next.js process (systemd) behind nginx on a small VPS — 1 vCPU, 1 GB RAM target; no local ML models, no vector scans in Node, no `next build` on the server (architecture map §Constraints). nginx is ours and sets the client address the app trusts.
- Feature modules `src/modules/<m>/{domain,application,infra}` with an isomorphic `index.ts` and a server-only `server.ts` ([ADR-0004](../../adr/0004-organize-code-as-feature-modules.md) and its amendment). `search` and `ingest` are empty barrels today. `issues` holds `issue`, `issue_number`, `issue_variant` (with `cover_version` and `published_at`, written only by this feature's publish) and exposes the publish lock `withLockedVariant(variantId, fn)` ([issue-create ADR-0006](../issue-create/adr/0006-serialize-delete-and-publish-by-locking-the-variant-row.md)) and an `ArticleCounts` port for the Admin list. `auth` holds Admin sessions as server records behind an opaque cookie ([admin-login ADR-0001](../admin-login/adr/0001-keep-admin-sessions-as-server-records-behind-an-opaque-cookie.md)), the guards `requireAdminPage` / `adminRoute` / `adminAction` ([admin-login ADR-0002](../admin-login/adr/0002-check-the-admin-session-in-every-admin-page-and-action.md)) and `addressKey` (one IPv4 address or one IPv6 /64 block).
- Server actions accept at most 1 MB, so file uploads go to Admin route handlers that check the session before reading the body ([issue-create ADR-0005](../issue-create/adr/0005-receive-cover-uploads-in-route-handlers-that-check-the-session-first.md)).
- Read contract owed to cover-archive ([its data-model](../cover-archive/data-model.md) §article): an `article` table with `variant_id`, `position`, `title`, `slug`, unique by (`variant_id`, `position`); the publication marker written in the same transaction as the articles; articles read only through a Published variant, so unpublished preview rows never sit in that table.

**Organisational.**
- One developer — the Admin, i.e. the site's owner (learning while building, test-first); no launch deadline.
- Roadmap step 5, after cover-archive (step 4, in progress — its read repository waits for the `article` table this feature creates). The launch carries the 2026 issues; older issues follow through the same upload flow.
- Budget: all paid services together ≤ 1000 UAH/month (spec §6), which covers the database tier and the embeddings provider.

**Conventions.**
- [CLAUDE.md](../../../CLAUDE.md) and [architecture map §Conventions](../../architecture-map.md#conventions-cited--the-rules-a-new-feature-must-match).
- Errors: `NotFoundError` / `ValidationError` / `UnauthorizedError` / `ConflictError` from `src/shared/errors`; pages map `NotFoundError` to `notFound()`; no stack traces or raw database errors to anyone. IDs: UUIDv7 internally; public addresses use the issue key and a readable slug, never an id.
- UI strings only in `messages/uk.json` + `messages/ru.json`; public links through `Link` from `@/i18n/navigation`. Admin strings in `src/app/admin/_lib/strings.ts`, Ukrainian only.
- Every layout mobile-first at a 375 px phone width, the Admin area included (owner decision 2026-11-29). Screen-level design is deferred to the design canon and `screens`, built last for all features.

**Regulatory / external.**
- Personal data: published articles carry what the paper prints — readers' full names, towns, sometimes a postal address and health details in letters. They become public web pages; the Admin is responsible and can remove such details in the preview before publishing (spec §6.1, AC-11).
- Reader questions are sensitive (health) and are sent to the embeddings provider to be understood; the site records them nowhere — not in its data, a cache, its logs or nginx's access log (spec AC-03b query rule, §6.1).
- Security review: required (spec §6.1) — new public input with a paid dependency, new Admin write actions, letter writers' personal data made public.

## 3. Context and scope

The ЗСЖ website answers a Reader's question with the paper's own articles and turns each answer into a reading path: the article page leads to more articles of the same issue, to similar articles of other issues, to the Subscribe call and to ordering the issue by phone. The Admin feeds it: one Word file per Language variant becomes a reviewed, tagged, published set of articles. Two outside parties shape the design — the paid embeddings provider, which must understand every Reader question (and so sees it, but nothing else of the Reader), and search engines and messengers, which list article pages and build link previews from them. Search result pages are deliberately kept out of search engines.

<!-- brownfield: admin-login, issue-create built; cover-archive in progress on this branch. Tables admin_session, issue, issue_number, issue_variant exist; modules search and ingest are empty; Embedder port exists without an adapter. Architecture map reflects 02dedb2 (pre-scaffold) — facts here come from the code at dec9848. -->

**External systems (in / out):**

| Actor or system | Type | Interaction |
|---|---|---|
| Reader | Person | Searches in their own words on the Ukrainian or Russian version, reads articles, shares their addresses, follows the Subscribe call, calls to order an issue |
| Admin | Person | Uploads a Language variant's Word file through the Admin area, corrects the split, tags, edits search-engine titles and descriptions, publishes or replaces the variant's articles. Any Admin-area request without a valid Admin session is refused and changes nothing (§8) |
| Embeddings API | System (external, paid) | Turns article passages (at publish) and Reader questions (at search) into vectors; receives the question text and nothing that identifies the Reader |
| Managed PostgreSQL (Neon) | System (external) | Holds articles, tags, addresses, search passages with their vectors, the Admin's preview and the monthly search count; receives vectors, never a Reader's question |
| Search engines and messengers | System (external) | Crawl and list article pages; build link previews from the search-engine title, description and the variant's Cover; told not to list search result pages |
| Subscription service (Ukrposhta) | System (external) | Target of the Subscribe call once the Admin sets its address; until then the site's «Subscription» page |
| Editorial office phone | External (person to call) | Target of the «order the whole issue by phone» offer; the number is set by the Admin in the server configuration |

**C4 Context (L1):**

```mermaid
C4Context
    title article-search — System Context

    Person(reader, "Reader", "Searches and reads the paper's articles in Ukrainian or Russian")
    Person(admin, "Admin", "Uploads Word files, corrects the split, tags, publishes")
    System(site, "ZSJ website", "Next.js app on the VPS: search page, article pages, Admin upload, preview and publish")
    SystemDb_Ext(db, "Managed PostgreSQL", "Neon with pgvector: articles, tags, addresses, search passages, previews, monthly search count")
    System_Ext(embed, "Embeddings API", "Paid multilingual embeddings: article passages and Reader questions to vectors")
    System_Ext(crawlers, "Search engines and messengers", "List article pages, build link previews")
    System_Ext(subs, "Subscription service", "Ukrposhta subscription page for the newspaper")

    Rel(reader, site, "Searches, reads articles, shares addresses", "HTTPS")
    Rel(admin, site, "Uploads, corrects, tags, publishes", "HTTPS")
    Rel(site, embed, "Embeds passages at publish and questions at search", "HTTPS")
    Rel(site, db, "Reads and writes articles, passages, previews", "TLS")
    Rel(crawlers, site, "Crawls article pages, fetches previews", "HTTPS")
    Rel(reader, subs, "Follows the Subscribe call", "HTTPS")
```

## 4. Solution strategy

**Target surface: `web-frontend`.** Everything this feature adds is HTML served by the existing Next.js app: the public search page, article pages and the completed «page not found» page, and the Admin upload, preview and publish pages. The Admin pages call one Admin route handler (the Word upload) and server actions, used only by the site's own pages, so no `backend-service` contract for outside clients is authored. Reading a file and publishing run inside the Admin's request (seconds to tens of seconds; targets 30 s and 2 min, spec §6) — no background worker. A single surface — inline, not an ADR.

**UI architecture (web-frontend):** server-rendered React Server Components, rendered per request (as cover-archive ADR-0001). The search page is a plain GET form whose question travels in the address (`?q=`), so results, «nothing found», the Russian fallback and every refusal are states of one server-rendered page that works without JavaScript (ux-flows Platform decisions). The article page is server-rendered with its search-engine metadata. In the Admin area the upload form is a client component on `AdminForm` that sends the file to a guarded route handler and shows that the file is being read; the preview list and the preview article are server-rendered pages whose corrections are small server actions applied at once (no separate «save»); tag suggestions come from a server action; publishing goes through a confirmation step and a server action. The UI reuses the repo's foundation (Tailwind + shadcn/ui in `src/components/ui/`, `SubscribeCall`, `IssueTile`, tokens in `src/app/globals.css`); screen-level design belongs to `screens` and the design canon.

**Top strategic choices (the seeds for ADRs):**

1. **Three modules, one locked publish transaction** ([ADR-0001](adr/0001-own-articles-in-issues-and-passages-in-search-publish-in-one-transaction.md)) — `issues` owns the published article set (articles, tags, search-engine fields, addresses) and its reads; `search` owns passages with vectors, the limits and the query; `ingest` owns the Word file, the preview and publishing. Vectors are computed first, then one transaction under issue-create's variant lock writes articles, passages and `published_at` together — all or nothing (quality goal 2).
2. **The preview is a database record tied to the Admin session** ([ADR-0002](adr/0002-keep-the-preview-as-a-database-record-tied-to-the-admin-session.md)) — one row per variant, deleted with its Admin session; corrections are pure functions over the stored document, so half an hour of work survives a restart and never reaches Readers.
3. **Word files are read from their XML, and the split is proposed from paragraph styles and formatting** ([ADR-0003](adr/0003-read-the-docx-xml-directly-and-propose-the-split-from-paragraph-styles.md)) — capped unzip, entity-free streaming parse in slices, one file at a time (quality goal 4); a pure, fixture-tested rule finds titles, two-paragraph titles and rubric labels (≥ 90% on the sample).
4. **Search over paragraph passages; the best passage is the Excerpt** ([ADR-0004](adr/0004-search-paragraph-passages-by-vector-similarity-and-show-the-best-one-as-the-excerpt.md)) — `text-embedding-3-small` at 512 dimensions, one provider call per search, a similarity bar from server configuration, a uk→ru fallback with the same vector (quality goal 1).
5. **Searches are limited per address in memory and per month in the database, and the question is recorded nowhere** ([ADR-0005](adr/0005-limit-searches-with-an-in-memory-minute-window-and-a-database-monthly-count.md)) — refusals make no paid call; no cache, no logs, path-only nginx logs (quality goal 3).
6. **Every published address lives in a register that outlives its article** ([ADR-0006](adr/0006-keep-every-published-article-address-in-a-register-that-outlives-its-article.md)) — `/archive/<issue key>/<slug>`, renamed addresses redirect, removed ones stay «page not found», none is ever reused (quality goal 2).

Each tactical decision in later sections should trace to one of these seeds. Tactical decisions that *contradict* a strategic choice are red flags — surface them in §11.

## 5. Building block view

The feature follows the repo's layered feature-module style (ADR-0004): pure rules in `domain/`, use cases receiving ports in `application/`, Drizzle repositories and outside adapters in `infra/`, thin Next.js pages, server actions and one route handler in `src/app/` that import only `@/modules/<m>` or `@/modules/<m>/server`. It fills the empty `ingest` and `search` modules, grows `issues` by the published article set (ADR-0001), adds the first `Embedder` adapter in `src/shared/embeddings`, and reuses `auth` for every Admin guard and for `addressKey`. Modules talk by direct in-process calls; the only shared state between them is the publish transaction handed out by `issues.withLockedVariant`.

**Internal decomposition:**

```
src/shared/embeddings/
└── openai.ts          Embedder adapter: text-embedding-3-small at 512 dims, batching, timeout; never logs inputs
src/modules/ingest/                          (Admin side — ADR-0002, ADR-0003)
├── domain/            paragraph model; split proposal (title scoring, two-paragraph titles, rubric labels, fragments);
│                      preview document + corrections (join, split at a paragraph, exclude, edit title/text, tags,
│                      search-engine fields); prefill of search-engine title (≤ 70) and description (≤ 160);
│                      re-upload matching (title, then place in the paper); publish rules (AC-13, AC-20)
├── application/       uploadVariantFile, getPreview, correctPreview, suggestTags, publishVariant; ports: DocxReader,
│                      PreviewStore, VariantLookup (issues), ArticleSetWriter (issues), PassageBuilder + PassageWriter (search)
├── infra/             schema.ts (preview); DOCX reader (capped unzip, entity-free streaming XML, one file at a time);
│                      Drizzle preview store; compose.ts
├── index.ts           types and limits (10 MB, field limits) for Admin client components
└── server.ts          the use cases above, wired
src/modules/search/                          (public search — ADR-0004, ADR-0005)
├── domain/            question rule (1–200 characters with some text); passage cutting; result shaping (best passage
│                      per article, bar, ≤ 10, uk→ru fallback rule)
├── application/       searchArticles; buildPassages (for publish); ports: PassageIndex, MinuteWindow, MonthlyCount, Embedder
├── infra/             schema.ts (passages with vector and model id, monthly count); Drizzle passage index and writer;
│                      in-memory minute window keyed by addressKey; Drizzle monthly count; compose.ts
├── index.ts           question rule and result types
└── server.ts          searchArticles, buildPassages, the passage writer
src/modules/issues/                          (grows — ADR-0001, ADR-0006)
├── domain/            slug (per-language transliteration, ≤ 60 at a whole word, suffix); tag key (case and spaces
│                      ignored, first spelling kept); article body blocks (paragraph | sub-heading); «More from this
│                      issue» order (following, wrapping) and «Similar articles» order (shared tags, then newer issue)
├── application/       getArticlePage (resolve address → page | redirect | not found), cardsFor(ids), tagSuggestions,
│                      replaceArticleSet(tx, …), ArticleCounts implementation
├── infra/             schema.ts adds article, tag, article_tag, address register (shapes per `data-model`); Drizzle reads and writer
└── server.ts          adds the use cases above
src/app/[locale]/search/page.tsx                     SCR-01 search page (GET ?q=, no-store, noindex)
src/app/[locale]/archive/[key]/[slug]/page.tsx       SCR-02 article page + generateMetadata (title, description, Cover image)
src/app/[locale]/not-found.tsx                       SCR-03 completed: search link added (owned here, cover-archive §1)
src/app/admin/issues/[key]/[lang]/articles/          SCR-08 upload, SCR-09 preview, SCR-10 preview article, SCR-11 confirmation
src/app/admin/api/variants/[variantId]/articles/route.ts   Word upload route handler (adminRoute first, size cap before the body)
src/components/                                      search field/link in the site header; result card (reuses IssueTile's Cover);
                                                     SubscribeCall and the phone-order offer read configured values
```

**Contract with the neighbouring features** (columns are `data-model`'s job):

| What | Rule |
|---|---|
| `article` for cover-archive | `variant_id`, `position` (1 … n, paper order), `title`, `slug` (current), unique (`variant_id`, `position`); rows exist only for published articles; replaced as a set in the publish transaction |
| Publication marker | `issue_variant.published_at` set by the first publish inside `withLockedVariant`, never cleared; a replacement keeps it |
| Article counts in the Admin list | `issues`' `ArticleCounts` port gets its real implementation (count of a variant's articles) |
| Upload precondition (AC-17) | the upload page and route look up the variant by issue key and language through `issues`; no variant → «create the Issue and its variant with a cover first» |
| Language switch from an article page | unchanged — cover-archive ADR-0003 maps the article address to the other language's archive with the year hint |
| «Page not found» | owned here; cover-archive built the step-4 version, this feature adds the search link |

**C4 Container (L2):**

```mermaid
C4Container
    title article-search — Containers

    Person(reader, "Reader", "Searches and reads articles in Ukrainian or Russian")
    Person(admin, "Admin", "Uploads Word files, corrects, tags, publishes")
    System_Ext(crawlers, "Search engines and messengers", "List article pages, build link previews")
    System_Ext(embed, "Embeddings API", "text-embedding-3-small, 512 dimensions")

    Container_Boundary(site, "ZSJ website - one Next.js process on the VPS") {
        Container(publicUi, "Search and article pages", "Next.js App Router, React Server Components", "web-frontend: search page, article page, not-found page")
        Container(adminUi, "Admin article pages and upload route", "Next.js, route handler, server actions", "web-frontend: upload, preview, preview article, publish confirmation")
        Container(authMod, "auth module", "TypeScript", "Admin session guard, addressKey")
        Container(ingestMod, "ingest module", "TypeScript, domain / application / infra", "Word reading, split proposal, preview, publish orchestration")
        Container(searchMod, "search module", "TypeScript, domain / application / infra", "Passages, limits, search by meaning")
        Container(issuesMod, "issues module", "TypeScript, domain / application / infra", "Published articles, tags, address register, publish lock, article reads")
        Container(coverRoute, "Cover route", "Next.js route handler, cover-archive", "Covers of Published variants for cards and link previews")
    }

    ContainerDb(db, "Main DB", "Managed PostgreSQL + pgvector (Neon)", "articles, tags, address register, passages with vectors, previews, monthly search count")

    Rel(reader, publicUi, "Searches, reads, shares", "HTTPS via nginx")
    Rel(crawlers, publicUi, "Crawls article pages", "HTTPS via nginx")
    Rel(crawlers, coverRoute, "Fetches Covers for previews", "HTTPS via nginx")
    Rel(admin, adminUi, "Uploads, corrects, publishes", "HTTPS via nginx")
    Rel(publicUi, searchMod, "Searches a question", "in-process")
    Rel(publicUi, issuesMod, "Gets cards and article pages", "in-process")
    Rel(publicUi, authMod, "Gets the address key", "in-process")
    Rel(adminUi, authMod, "Requires an Admin session first", "in-process")
    Rel(adminUi, ingestMod, "Uploads, corrects, publishes", "in-process")
    Rel(ingestMod, issuesMod, "Looks up the variant, locks it, writes the article set", "in-process")
    Rel(ingestMod, searchMod, "Builds and writes passages in the same transaction", "in-process")
    Rel(searchMod, embed, "Embeds questions and passages", "HTTPS")
    Rel(ingestMod, db, "Reads and writes previews", "Drizzle over TLS")
    Rel(searchMod, db, "Reads nearest passages, counts searches", "Drizzle over TLS")
    Rel(issuesMod, db, "Reads and writes articles, tags, addresses", "Drizzle over TLS")
```

## 6. Runtime view

**Critical flow 1: search by meaning** (US-01, US-02, US-03 — AC-01 to AC-05)

```mermaid
sequenceDiagram
    actor Reader
    participant Pages as Search and article pages
    participant Search as search module
    participant Embed as Embeddings API
    participant Issues as issues module
    participant DB as Main DB
    Reader->>Pages: submits a question on the Ukrainian version, the question in the address
    Pages->>Search: search (uk, question, address key)
    alt question empty, only punctuation or over 200 characters
        Search-->>Pages: invalid question
        Pages-->>Reader: «1 to 200 characters of text», question kept, no search
    else 20 searches from this address within the last minute
        Search-->>Pages: too many searches
        Pages-->>Reader: «try again in a minute», question kept
    else valid and within the minute window
        Search->>DB: increments this month's count if below the limit
        alt monthly limit reached
            DB-->>Search: not incremented
            Search-->>Pages: unavailable
            Pages-->>Reader: «search is temporarily unavailable» with the archive
        else counted
            Search->>Embed: embeds the question
            alt provider fails or times out
                Embed-->>Search: error
                Search-->>Pages: unavailable
                Pages-->>Reader: «search is temporarily unavailable» with the archive
            else vector
                Embed-->>Search: vector
                Search->>DB: nearest uk passages by the vector
                DB-->>Search: passages with scores
                Search->>Search: best passage per article, drops those under the bar, keeps 10
                opt no uk article left
                    Search->>DB: nearest ru passages by the same vector
                    DB-->>Search: passages with scores
                end
                Search-->>Pages: article ids, Excerpts, language, or nothing
                alt articles found
                    Pages->>Issues: cards for the article ids
                    Issues->>DB: titles, issue keys, Cover addresses, current addresses
                    DB-->>Issues: rows
                    Issues-->>Pages: cards
                    Pages-->>Reader: up to 10 cards (ru ones under the notice), one Subscribe call
                else nothing close enough
                    Pages-->>Reader: «nothing found», archive link and the Subscribe call
                end
            end
        end
    end
    Note over Pages,DB: the question is never stored, cached or logged, the database receives only its vector
```

**Critical flow 2: publish a Language variant** (US-07, US-08 — AC-13, AC-14, AC-15, AC-20)

```mermaid
sequenceDiagram
    actor Admin
    participant AdminUi as Admin article pages
    participant Ingest as ingest module
    participant Search as search module
    participant Embed as Embeddings API
    participant Issues as issues module
    participant DB as Main DB
    Admin->>AdminUi: confirms publishing on the confirmation step
    AdminUi->>Ingest: publish (variant id), Admin session checked first
    Ingest->>DB: reads this session's preview of the variant
    DB-->>Ingest: preview document
    alt an article without a tag, or a search-engine field out of limits
        Ingest-->>AdminUi: blocked, names articles and fields
        AdminUi-->>Admin: preview with what to fix
    else rules pass
        Ingest->>Search: build passages for the final articles
        Search->>Embed: embeds passages in batches
        alt provider fails
            Embed-->>Search: error
            Search-->>Ingest: failed
            Ingest-->>AdminUi: publishing failed
            AdminUi-->>Admin: «publishing failed», preview kept to retry
        else vectors
            Embed-->>Search: vectors
            Search-->>Ingest: passages with vectors
            Ingest->>Issues: with the variant row locked
            Issues->>DB: locks the variant row by id
            alt the variant no longer exists
                Issues-->>Ingest: not found
                Ingest-->>AdminUi: variant gone
                AdminUi-->>Admin: «this variant no longer exists», nothing published
            else locked
                Ingest->>Issues: replace the article set in the transaction
                Issues->>DB: writes articles, tags, search-engine fields, address register rows, removes unmatched articles
                Ingest->>Search: replace passages in the same transaction
                Search->>DB: writes the variant's passages
                Ingest->>Issues: mark published if not yet
                Issues->>DB: sets published_at and commits
                alt commit fails
                    DB-->>Issues: error, everything rolled back
                    Issues-->>Ingest: failed
                    Ingest-->>AdminUi: publishing failed
                    AdminUi-->>Admin: «publishing failed», Readers still see the old state, preview kept
                else committed
                    DB-->>Issues: ok
                    Issues-->>Ingest: N articles published
                    Ingest->>DB: deletes the preview
                    Ingest-->>AdminUi: N articles published
                    AdminUi-->>Admin: list of Issues at the Issue, «N articles published»
                end
            end
        end
    end
```

The `sequences` stage adds the remaining flows (article page and address resolution, upload and preview, corrections and re-upload matching, link previews) and maps every AC to a flow or branch.

## 7. Deployment view

No new deployment unit: the pages, the upload route and the three modules run in the one Next.js process (standalone build, systemd) behind nginx on the VPS planned for roadmap step 6, using the managed PostgreSQL that already holds Issues and sessions. New are one outbound dependency (the embeddings provider over HTTPS), a few configuration values, and three nginx settings.

**Configuration** (declared in `src/shared/env` and `.env.example`; changing one needs a restart, never a code change):
- `EMBEDDINGS_API_KEY` (exists) — the provider key; the provider account also carries a monthly spending cap above the expected spend (ADR-0005 backstop).
- `SEARCH_MONTHLY_LIMIT` — Reader searches per calendar month, default 50 000 (spec §6).
- `SEARCH_MIN_SIMILARITY` — the «close enough» bar, default set from the owner's 20 test questions (ADR-0004, spec §8).
- `SUBSCRIPTION_URL` — optional; empty → the Subscribe call leads to the site's «Subscription» page (spec §8).
- `ORDER_PHONE` — optional; the number the «order the whole issue by phone» offer shows; empty → the offer is not shown (spec §8).

**nginx:**
- The site's access log uses the path without the query string (`$uri`, not `$request_uri`), so no question reaches a log (ADR-0005).
- The Word upload route accepts a body slightly above 10 MB; every other Admin route keeps the default limit.
- Admin article pages and actions get a read timeout of 150 s, so a publish up to the 2-minute target is not cut off (§4).

**Monitoring:**
- journald events without any question text: per-address limit hit, monthly limit reached, provider failure or timeout (search and publish), publish completed or failed with variant, article count and duration, file refused with its reason.
- Response time from nginx's access log (path only) for search and article pages — the «server timing» of spec §6, checked in the first week after launch.
- The provider's usage dashboard, monthly, against the budget (spec §6).
- Uptime check on one article page (spec §6 availability), set up with the deploy.

**Scaling thresholds:**
- Volume: about 80 articles and 1 200 passages per variant, up to 48 variants a year; at launch only the 2026 variants.
- If search p95 approaches 1.5 s on the VPS, add an approximate vector index on passages (`data-model` option); if Neon's cold start dominates, move to its paid tier.
- When the database nears Neon's free-tier storage (older years being added), move to the paid tier within the ≤ 1000 UAH/month budget, or store vectors at half precision.

## 8. Crosscutting concepts

| Concept | Convention | Where defined |
|---|---|---|
| Authorization | Every Admin article page calls `requireAdminPage` first; the upload route returns through `adminRoute()` before reading the body; every correction, tag suggestion and publish action returns through `adminAction()`; a request without a valid Admin session is refused and changes nothing (AC-16); the structural guard test covers every new Admin file | admin-login ADR-0002, issue-create ADR-0005 |
| Visibility | Articles and passages exist only for published articles, written in the publish transaction; the preview lives in its own table (ADR-0002); article reads go through `publishedIn(language)`; nothing of a preview reaches a public page, a list or search | ADR-0001, cover-archive ADR-0002 |
| Privacy of questions | The question travels only in the page address and to the embeddings provider; never stored, cached or logged by the app or nginx; search pages `no-store` + `noindex`; the page title never repeats it | ADR-0005 |
| Rendering untrusted text | Article text is stored as blocks (paragraph or sub-heading) and rendered as React text, never as HTML; titles, Excerpts, tags and questions likewise; nothing from a file or a question runs in a browser (spec §6.1) | here |
| Addresses / IDs | Articles at `/archive/<issue key>/<slug>` (`/ru/…` for Russian variants), slug per ADR-0006; a renamed address redirects permanently, a removed one is «page not found»; UUIDv7 internally, ids never in public addresses | ADR-0006, CLAUDE.md |
| Language | The search language is the site version's language; a Russian-variant card on the Ukrainian version links to its one address on the Russian version; «More from this issue» and «Similar articles» stay in the page's variant language (AC-09); Tags belong to one language and are matched case- and space-insensitively, shown as first saved | spec AC-05, AC-09, AC-13b |
| Search engines / previews | Article pages: `generateMetadata` with the Admin's search-engine title and description, the Open Graph image at the variant's full Cover address (cover-archive Cover route), canonical address, no other-language counterpart, indexable; search pages `noindex`; renamed addresses answer with a permanent redirect | spec AC-18, AC-19 |
| Error handling | `ValidationError` (question rule, file refusals with their reason, publish blocked with articles and fields), `NotFoundError` (address, variant gone), `ConflictError` (stale preview correction); «too many searches» and «temporarily unavailable» are page states, not errors; no stack traces or provider messages shown | CLAUDE.md, here |
| Concurrency | Publish under the variant row lock (issue-create ADR-0006); one Word file read at a time per process; a preview correction carries the document version and a stale one is refused | ADR-0002, ADR-0003 |
| Configuration | Limits, the similarity bar, the subscription address and the phone number come from `getEnv()` (§7); the Subscribe call and the phone offer read them in one component each | CLAUDE.md, spec §8 |
| Internationalisation | Public strings in `messages/uk.json` + `messages/ru.json`; Admin strings in `src/app/admin/_lib/strings.ts`; «№11, 2026» from `formatIssueLabel` | CLAUDE.md |
| Caching | Search pages `no-store`; article pages rendered per request without a page cache (as cover-archive ADR-0001); Covers keep their 60 s cache | cover-archive ADRs |
| Logging | Events of §7 only; never the question, the article text or the uploaded file's name and content | ADR-0005, here |

## 9. Architecture decisions

| # | Title | Status | Section |
|---|---|---|---|
| 0001 | Own articles in `issues` and search passages in `search`, and publish both in one locked transaction driven by `ingest` | Accepted | §4 |
| 0002 | Keep the preview as a database record tied to the Admin session | Accepted | §4 |
| 0003 | Read the .docx XML directly and propose the split from paragraph styles and formatting | Accepted | §4 |
| 0004 | Search paragraph passages by vector similarity and show the best one as the Excerpt | Accepted | §4 |
| 0005 | Limit searches with an in-memory minute window per address and a database monthly count, and record the question nowhere | Accepted | §4 |
| 0006 | Keep every published article address in a register that outlives its article | Accepted | §4 |

ADR files live under `docs/features/article-search/adr/NNNN-<title>.md`.

## 10. Quality requirements

**QG-1. Honest, fast search**
- **When:** a Reader searches on the Ukrainian or Russian version — the owner's 20 test questions, a question with no answer in the paper («ремонт автомобіля», AC-04), and on the Ukrainian version a question only Russian-variant articles answer (AC-05).
- **Then:** on the owner-written set of 20 test questions, ≥ 16 have a relevant article among the first 3 results; latency p95 — search, from submit to results shown — ≤ 1.5 s; at most 10 results, closest first; no article under the similarity bar is shown; Russian-variant results appear on the Ukrainian version only under the notice and only when no Ukrainian one passes the bar.
- **How verify:** owner spot-check of the 20 questions before launch and after each tuning (spec §6); integration tests on PGlite with the fake `Embedder` for the bar, the 10 cap, the best-passage Excerpt and the one-way fallback; server timing on search requests (nginx request time, path only), checked at launch on the VPS.

**QG-2. All-or-nothing publishing and permanent addresses**
- **When:** the Admin publishes a variant, replaces a published variant's 78 articles (AC-15), or a publish fails midway; Readers open old, renamed and removed addresses.
- **Then:** all articles become readable, searchable and listed at the same time, or none does and the preview stays to retry (AC-14); after a replacement no article of the old upload stays in search; a renamed article's old address leads to it, a removed one gives «page not found», and an address once published is never given to another article (AC-15b); preview articles never appear in search, on article pages or in any list (AC-16).
- **How verify:** integration tests that make the transaction fail after each write step and assert nothing changed for Readers; replacement tests on renamed, matched, unmatched and same-title articles asserting redirect, «page not found» and register uniqueness; a test that searches and lists while a preview exists.

**QG-3. Public search neither leaks nor overspends**
- **When:** one address floods search; the month's searches reach the limit; the provider fails.
- **Then:** ≤ 20 searches per minute per address, beyond it that Reader sees «too many searches — try again in a minute» (AC-03b) while other addresses keep searching; when the monthly search limit (default 50 000, set in server configuration) is reached, search turns «temporarily unavailable» (AC-03) and the rest of the site keeps working; publishing variants does not count toward it and is never blocked by it; the question appears in no table, cache, application log or nginx log.
- **How verify:** unit tests of the minute window and the monthly count rule (spec §6 «rule checked in tests»); an integration test that searches with a marker question and then scans every table and the captured logs for it; nginx configuration review for the path-only log format; provider usage dashboard monthly.

**QG-4. Admin work stays light on a small server**
- **When:** the Admin uploads the sample variant file and publishes ≈ 80 articles while Readers use public pages.
- **Then:** preview of a Language variant after upload ≤ 30 s for a Word file up to 10 MB; publishing a variant (≈ 80 articles) ≤ 2 min, without slowing public pages — public page p95 stays within target during it; latency p95 — article page — ≤ 500 ms; on the sample Russian variant of Issue №11 the proposed split matches ≥ 90% of the article titles before Admin corrections.
- **How verify:** fixture test on the sample file for the split accuracy; timed upload and publish of the sample variant in the integration environment; server timing on article page requests, also sampled during a publish.

Availability is inherited from all public pages: 99% monthly for public pages, verified by the uptime check on the VPS (§7).

## 11. Risks and technical debt

| Risk / debt | Severity | Mitigation | Owner |
|---|---|---|---|
| Search relevance misses 16 of 20 with `text-embedding-3-small` on Ukrainian questions | Medium | Tune the bar and passage cutting on the 20 questions; switch to `text-embedding-3-large` at the same 512 dimensions (re-embed script, ADR-0004) | Pavlo |
| Open question carried from spec §8: the «close enough» bar is unknown until tried on real articles | Open question | Resolve before `/sdd:tasks article-search`; a server configuration value (§7), default chosen on the owner's 20 test questions | Pavlo |
| Open question carried from spec §8: the exact address of Ukrposhta's subscription page for the Subscribe call | Open question | Resolve before roadmap step 6 (deploy); set in `SUBSCRIPTION_URL` (§7) without a code change, until then the Subscribe call leads to the «Subscription» page | Pavlo |
| Open question carried from spec §8: the phone number of the «order the whole issue by phone» offer (AC-06) | Open question | Resolve before roadmap step 6 (deploy); set in `ORDER_PHONE` (§7) without a code change, until then the offer is not shown | Pavlo |
| The split rule is tuned on one sample file; other issues may be laid out differently and split worse | Medium | Fixture test on the sample; the Admin corrects in the preview; add a second sample file when one splits badly | Pavlo |
| Passages outgrow Neon's free-tier storage once older years are published | Medium | §7 threshold — paid tier within the budget, or half-precision vectors (`data-model`) | Pavlo |
| A publish request is cut off by a proxy timeout, or embedding ≈ 1 200 passages takes longer than expected | Low | 150 s Admin read timeout (§7); vectors computed before the lock in batches; a failure leaves Readers' view and the preview untouched | Pavlo |
| Letters' personal details (names, addresses, health) published by mistake | Medium | The Admin edits text in the preview (AC-11); a replacement marks changed texts to re-check (AC-15); the Admin is responsible (spec §6.1) | Pavlo |
| The provider receives Reader questions (health topics) | Low | Accepted (project ADR-0003); nothing identifying the Reader is sent; nothing is stored on the site (ADR-0005) | Pavlo |
| Cross-module transaction: `ingest` hands `issues`' transaction to `search`'s writer; a writer that opens its own transaction would break all-or-nothing | Medium | Writers take the `tx` as a parameter and have no other way to write; QG-2 failure-injection tests | Pavlo |
| The architecture map reflects the pre-scaffold commit `02dedb2` | Low | Run `/sdd:survey` after this feature is designed; this SAD's §2 facts come from the code at `dec9848` | Pavlo |

**Accepted debt (acceptable in v1, plan to fix later):**
- No per-article editor after publishing — corrections go through re-uploading the variant (spec §3).
- Every publish re-embeds all passages of the variant, even unchanged ones (cents per publish).
- The per-address search window lives in process memory and resets on restart (ADR-0005).
- No tag pages; Tags drive «Similar articles» only (spec §3).

## 12. Glossary

| Term | Meaning |
|---|---|
| Article | One complete piece of the newspaper with its own title in a Language variant; published articles live in `issues` (CONTEXT) |
| Excerpt | The 2–3 sentences of an Article that best match a Reader's question — here, the best-matching passage (feature CONTEXT, ADR-0004) |
| Passage | A paragraph-sized piece of an Article (about 2–3 sentences) with its vector, the unit search compares with a question; exists only for published articles (proposed for CONTEXT) |
| Tag | A free-text label of one language the Admin gives an Article, compared ignoring case and extra spaces, never shown to Readers, used only for «Similar articles» (feature CONTEXT) |
| Preview | The Admin's not-yet-published split of one Language variant with its corrections, tags and search-engine fields; lives only for the Admin session (spec AC-10, ADR-0002; proposed for CONTEXT) |
| Search-engine title / description | The page title (≤ 70) and description (≤ 160) search engines and link previews show for an Article page, prefilled and editable before publishing (spec AC-19, AC-20) |
| Slug | The title of an Article in Latin letters, lower case, joined by hyphens, ≤ 60 characters — the last part of its address (ADR-0006) |
| Address register | The record of every Article address ever published and what it leads to — the Article, or «removed» (ADR-0006) |
| Similarity bar | The minimum closeness between a question and an Article's best passage for the Article to be shown — the «close enough» of spec AC-04 (ADR-0004) |
| Language variant / Published variant / Issue / Cover / Archive | As in the project CONTEXT |
| Subscribe call | The link to the subscription service the Admin names, or the site's «Subscription» page until then (CONTEXT) |
| Reader / Admin | Anyone using the public site without signing in / the single owner who publishes content (CONTEXT) |
