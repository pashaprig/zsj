# Epic — article-search

> **Spec:** [spec.md](../spec.md) · **Design:** [sad.md](../sad.md) · **Data model:** [data-model.md](../data-model.md) · **API:** [openapi.yaml](../contracts/openapi.yaml) + [api-sync-report.md §C](../contracts/api-sync-report.md) · **Screens:** [screens.md](../screens.md) · **UX flows:** [ux-flows.md](../ux-flows.md) · **ADRs:** [adr/](../adr/)

## Goal

A Reader asks the newspaper a question in their own words on the Ukrainian or the Russian version and gets up to ten of the paper's own articles, each with the best-matching Excerpt, or an honest «nothing found». Every article has one permanent, readable, search-engine-visible address that leads on to more of the paper and to the Subscribe call. The Admin turns a Language variant's Word file into published, tagged, searchable articles in one sitting, and can replace them later without breaking shared links. Shipping this epic meets the three goals of spec §2.

## Scope

- **In:** the `issues` module grows the published article set (articles, tags, address register, article reads, `ArticleCounts`); the empty `search` and `ingest` modules are filled; the first `Embedder` adapter in `src/shared/embeddings`; four configuration values in `src/shared/env`; public pages SCR-01 (search), SCR-02 (article), SCR-03 (completed «page not found»); Admin pages SCR-08 … SCR-11 and the upload route; changes to `SiteHeader`, `SubscribeCall`, `VariantCell`; new `ArticleCard`, `ArticleLinkList`, `PhoneOrderCall`, `PreviewRow`, `TagInput`; shadcn `Badge` and `Textarea`.
- **Out:** PDF upload; links between the two Language variants; an embargo or paywall; on-site analytics; editing one article after publishing; images inside articles; tag pages (spec §3). E2E tests — the owner checks the screens by hand at 375 px. The nginx settings of sad.md §7 (path-only access log, 10 MB body on the upload route, 150 s Admin read timeout) belong to the deploy step (roadmap step 6).

## External prerequisites and dependents

- **cover-archive T5** (archive read repository) is `blocked` on this epic's T1 — it starts once the live `article` table exists.
- **T18 / T19** show Cover pictures through cover-archive's public Cover route (its T12) and build the absolute `og:image` with its `SITE_URL` (its T7). Pipeline order builds cover-archive first; if not, these tasks still pass their tests and the pictures appear when those land.
- **Owner inputs:** the expected-titles list of the sample file (T6); the similarity bar is a provisional `0.35` until tuned on the owner's 20 test questions (spec §8, T4); `SUBSCRIPTION_URL` and `ORDER_PHONE` before deploy (spec §8).

## Task map

```mermaid
flowchart LR
    T1["T1 migration: seven tables"]
    T2["T2 domain: article rules"]
    T3["T3 domain: search rules"]
    T4["T4 infra: embedder + env"]
    T5["T5 infra: docx reader"]
    T6["T6 domain: split proposal"]
    T7["T7 domain: preview document"]
    T8["T8 domain: re-upload matching"]
    T9["T9 infra: article set writer"]
    T10["T10 infra: article page reads"]
    T11["T11 infra: search store"]
    T12["T12 app: search use cases"]
    T13["T13 app: upload + preview views"]
    T14["T14 app: corrections + tag suggestions"]
    T15["T15 app: publish"]
    T16["T16 ports: upload route"]
    T17["T17 ui: public calls"]
    T18["T18 ui: search page SCR-01"]
    T19["T19 ui: article page SCR-02"]
    T20["T20 ui: upload page SCR-08"]
    T21["T21 ui: preview page SCR-09"]
    T22["T22 ui: preview article SCR-10"]
    T23["T23 ui: publish SCR-11"]
    T5 --> T6
    T2 --> T7
    T6 --> T7
    T7 --> T8
    T1 --> T9
    T2 --> T9
    T1 --> T10
    T2 --> T10
    T1 --> T11
    T3 --> T11
    T3 --> T12
    T4 --> T12
    T10 --> T12
    T11 --> T12
    T1 --> T13
    T5 --> T13
    T6 --> T13
    T7 --> T13
    T8 --> T13
    T9 --> T13
    T9 --> T14
    T13 --> T14
    T9 --> T15
    T12 --> T15
    T13 --> T15
    T13 --> T16
    T4 --> T17
    T10 --> T18
    T12 --> T18
    T17 --> T18
    T10 --> T19
    T17 --> T19
    T9 --> T20
    T16 --> T20
    T14 --> T21
    T20 --> T21
    T21 --> T22
    T15 --> T23
    T21 --> T23
```

Waves (longest dependency path): 1 — T1, T2, T3, T4, T5 · 2 — T6, T9, T10, T11, T17 · 3 — T7, T12, T19 · 4 — T8, T18 · 5 — T13 · 6 — T14, T15, T16 · 7 — T20 · 8 — T21 · 9 — T22, T23.

## Tasks

See [tracker.md](./tracker.md) for status. Machine contract: [tasks.json](../tasks.json).

| # | Task | Layer | Blocked by | DoD (short) |
|---|---|---|---|---|
| T1 | [Promote the three staged migrations and declare the seven tables in the issues, search and ingest schemas](./create-article-search-tables.md) | migration | — | 3 migrations apply + revert; schema int test green |
| T2 | [Add slug, tag key, article body and reading-order rules to issues/domain](./article-rules-domain.md) | domain | — | unit tests for slug, tag key, body, reading orders |
| T3 | [Add the question rule, passage cutting, result shaping and the Kyiv month to search/domain](./search-rules-domain.md) | domain | — | unit tests for question rule, passages, shaping, month |
| T4 | [Add the OpenAI Embedder adapter and the feature's configuration values to env](./embedder-adapter-and-config.md) | infra | — | adapter unit tests (no network); env parses new values |
| T5 | [Read a .docx into a paragraph list with a capped unzip and an entity-free streaming XML parse](./docx-reader.md) | infra | — | reader unit tests: paragraphs + every refusal reason |
| T6 | [Propose the split of a variant into articles from paragraph styles and formatting](./split-proposal.md) | domain | T5 | split unit tests; ≥ 90% titles on the sample file |
| T7 | [Model the preview document with its corrections, search-engine prefill and publish rules](./preview-document-domain.md) | domain | T2, T6 | unit tests: every correction op, prefill, publish rules |
| T8 | [Match a re-upload's articles to the published ones and count what publishing will replace](./reupload-matching-domain.md) | domain | T7 | unit tests: matching, set_match, marks, counts |
| T9 | [Write a variant's article set in the publish transaction and read published articles, tags and counts](./article-set-writer.md) | infra | T1, T2 | int tests: first publish, replacement, rollback; tag reads; counts |
| T10 | [Resolve article addresses and read the article page, its end lists and search cards](./article-page-reads.md) | infra | T1, T2 | int tests: address resolution, end lists, cards |
| T11 | [Store passages, count monthly searches and keep the per-address minute window](./search-store.md) | infra | T1, T3 | int tests: passages, nearest read, monthly count; window unit tests |
| T12 | [Search by meaning and build passages through the search module, recording the question nowhere](./search-use-cases.md) | app | T3, T4, T10, T11 | order-of-checks unit tests; search + privacy int tests |
| T13 | [Upload a Word file into this session's preview and read the preview views](./upload-and-preview-use-cases.md) | app | T1, T5, T6, T7, T8, T9 | int tests: upload, replace, refusals, session scoping; 30 s timing |
| T14 | [Apply preview corrections and suggest tags through ingest use cases](./correction-use-cases.md) | app | T9, T13 | int tests: correct (ok / stale / gone / field errors / match_taken), suggest |
| T15 | [Publish a variant all-or-nothing under the variant lock, with the publish check](./publish-use-case.md) | app | T9, T12, T13 | int tests: publish, failure injection, conflict, visibility |
| T16 | [Receive the Word file in the guarded upload route handler](./upload-route.md) | ports | T13 | route tests for 200 / 400 reasons / 401 / 404 / 500 |
| T17 | [Add the search link to the header, the configurable Subscribe call, the phone-order offer and search on «page not found»](./public-calls.md) | ui | T4 | component tests: header link, SubscribeCall, PhoneOrderCall, not-found |
| T18 | [Build the search page (SCR-01) with ArticleCard](./search-page.md) | ui | T10, T12, T17 | component tests for all seven SCR-01 states |
| T19 | [Build the article page (SCR-02) with ArticleLinkList and its search-engine metadata](./article-page.md) | ui | T10, T17 | component + metadata tests for every SCR-02 state |
| T20 | [Build the upload page (SCR-08) and link it from the list of Issues](./upload-page.md) | ui | T9, T16 | component tests: every SCR-08 state; SCR-07 links + count |
| T21 | [Build the preview page (SCR-09) with PreviewRow and its join / exclude actions](./preview-page.md) | ui | T14, T20 | component tests: every SCR-09 state; action guarded |
| T22 | [Build the preview article page (SCR-10) with TagInput and the match select](./preview-article-page.md) | ui | T21 | component tests: every SCR-10 state; TagInput behaviour |
| T23 | [Build the publish confirmation (SCR-11) and the publish notices on the list of Issues](./publish-confirmation-page.md) | ui | T15, T21 | component tests: every SCR-11 state; SCR-07 notices |

## Risks / Hard rules

- **All-or-nothing publish** (ADR-0001, sad §11): the `issues` and `search` writers take the transaction as a parameter and have no other way to write; T15's failure-injection tests are the guard.
- **The question is recorded nowhere** (spec AC-03b query rule, ADR-0005): no table, cache, app log or nginx log holds it; search pages are `no-store` + `noindex` with a constant title; T12's marker test is the guard.
- **Previews never reach Readers** (AC-16, ADR-0002): previews live only in `variant_preview`; every public read goes through `publishedIn(language)`; T15's visibility test is the guard.
- **Every Admin page, action and route checks the session first** (admin-login ADR-0002): `requireAdminPage` / `adminAction` / `adminRoute`; `tests/admin-guard.test.ts` fails the build otherwise.
- **Untrusted text renders as text** (sad §8): article blocks, titles, Excerpts, tags and questions are React text, never HTML.
- **Module boundaries** (ADR-0004, CLAUDE.md): outside a module only `@/modules/<m>` or `@/modules/<m>/server`; only `infra/` touches Drizzle; cross-module FKs import table objects only, with the sanctioned eslint-disable line (data-model).
- **Split quality** (sad §11): tuned on one sample file; the Admin corrects in the preview.
