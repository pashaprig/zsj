# Epic — cover-archive

> **Spec:** [spec.md](../spec.md) · **Design:** [sad.md](../sad.md) · **Data model:** [data-model.md](../data-model.md) · **Screens:** [screens.md](../screens.md) · **API:** none (`target_surfaces: [web-frontend]`, no `contracts/`) · **ADRs:** [adr/](../adr/)

## Goal

Each language version of the site gets its own public Archive of Published variants — one year per page, Cover tiles with «№7–8, 2026» — and an Issue page per Published variant with its full Cover, all article titles in the paper's order, previous/next issue and the Subscribe call. Shipping it meets spec §2: a Reader sees every published issue in their language in a couple of clicks, every page leads further into the paper, and the archive never shows anything unpublished or from the other language.

## Scope

- **In:** `issues` module (domain / application / infra read path), `src/app/[locale]/archive/`, `src/app/[locale]/not-found.tsx` (minimal step-4 version), `src/app/covers/` route, `src/proxy.ts`, `src/components/` (IssueTile, YearSwitcher, SubscribeCall, LanguageSwitcher change), `SITE_URL` env, Playwright e2e.
- **Out:** reading printed pages / PDFs; filtering or search inside the archive; cover-only back issues; the two magazines; the latest issue on the home page (spec §3). Creating the `issue` / `issue_variant` / `article` tables and the publication marker (owned by issue-create and article-search — data-model.md); the search link on «page not found» and article pages (article-search, step 5).

## External prerequisites

T5 and T6 start `blocked` (owner decision 2026-11-28: the tables are created by their owners):

- **T5** needs `issue`, `issue_variant` (issue-create) and `article` + `published_at` (article-search) in the live `drizzle/` tree and `src/shared/db/schema.ts`.
- **T6** needs issue-create's design to fix the Cover file layout under `COVERS_DIR` and the module that owns Covers (sad.md §11).

T1–T4, T8 and T9 do not depend on them and can be built now.

## Task map

```mermaid
flowchart LR
    T1["T1 domain: issue key"]
    T2["T2 ui: switch year hint"]
    T3["T3 app: archive year"]
    T4["T4 app: issue page + cover"]
    T5["T5 infra: read repo (blocked)"]
    T6["T6 infra: cover files (blocked)"]
    T7["T7 wiring: public API"]
    T8["T8 ui: shared components"]
    T9["T9 ui: not-found"]
    T10["T10 ui: archive pages"]
    T11["T11 ui: issue page"]
    T12["T12 ports: cover route"]
    T13["T13 tests: freshness + latency"]
    T14["T14 tests: 360px e2e"]
    T1 --> T2
    T1 --> T3
    T1 --> T4
    T1 --> T8
    T3 --> T5
    T4 --> T5
    T4 --> T6
    T5 --> T7
    T6 --> T7
    T7 --> T10
    T8 --> T10
    T9 --> T10
    T7 --> T12
    T10 --> T11
    T11 --> T13
    T12 --> T13
    T11 --> T14
```

Waves: 1 — T1, T9 · 2 — T2, T3, T4, T8 · 3 — T5, T6 · 4 — T7 · 5 — T10, T12 · 6 — T11 · 7 — T13, T14. Serialized lanes: `messages/*.json` (T8 → T9 → T10 → T11), `archive/[key]/page.tsx` (T10 → T11).

## Tasks

See [tracker.md](./tracker.md) for status. Machine contract: [tasks.json](../tasks.json).

| # | Task | Layer | Blocked by | DoD (short) |
|---|---|---|---|---|
| T1 | [Issue-key parsing, label, sort key](./issue-key-domain.md) | domain | — | strict parse + «№7–8, 2026» unit tests |
| T2 | [Language switch → archive year hint](./language-switch-year-hint.md) | ui | T1 | `switchTarget` unit tests |
| T3 | [listArchiveYear / resolveArchiveYear](./archive-year-use-cases.md) | app | T1 | AC-02/03/04/09/11 against a fake |
| T4 | [getIssuePage / getPublicCover](./issue-page-and-cover-use-cases.md) | app | T1 | AC-05/06/07 against fakes |
| T5 | [publishedIn + Drizzle read repository](./archive-read-repository.md) | infra | T3, T4 + external | QG-1 integration test |
| T6 | [CoverFiles reader](./cover-file-reader.md) | infra | T4 + external | overwrite → new version |
| T7 | [Wire issues public API + SITE_URL](./wire-issues-public-api.md) | wiring | T5, T6 | smoke test with SITE_URL |
| T8 | [IssueTile, YearSwitcher, SubscribeCall](./archive-shared-components.md) | ui | T1 | render tests |
| T9 | [«Page not found» (step-4 version)](./not-found-page.md) | ui | — | uk/ru render test |
| T10 | [Archive root + year pages (SCR-01)](./archive-year-pages.md) | ui | T7, T8, T9 | AC-01/02/03/04/09/11 + dynamic |
| T11 | [Issue page (SCR-02)](./issue-page.md) | ui | T10 | AC-05/06/07/08/11 + dynamic |
| T12 | [Cover route, 60 s + ETag](./cover-route.md) | ports | T7 | 200/304/404 integration test |
| T13 | [Freshness + 600-issue latency tests](./freshness-and-latency-tests.md) | tests | T11, T12 | no frozen page; p95 ≤ 500 ms |
| T14 | [Playwright 360 px e2e](./phone-width-e2e.md) | tests | T11 | no sideways scroll, ≥2 tiles/row |

## Risks / Hard rules

- **One publication rule:** «Published variant of language L» is executed only by `publishedIn(language)` in `issues/infra` — every query, previous/next, year list and the Cover route; never a copy, never post-filtering (sad.md §8 Visibility).
- **Unpublished = missing:** an unpublished variant's page and Cover give exactly the same 404 as an Issue that never existed (spec AC-07, §6.1).
- **No other-language hints:** no page, switch link or metadata of an Issue page points to the other Language variant (spec AC-08, AC-09, ADR-0003).
- **No frozen pages:** every archive route and the Cover route opt out of static rendering (ADR-0001, sad.md §11 risk 1 — High).
- **Module boundary:** pages import only `@/modules/issues`; only `issues/infra` touches Drizzle; env only via `getEnv()` (CLAUDE.md).
- **Latency / weight:** both pages p95 ≤ 500 ms; year page ≤ 1.6 MB, Issue page ≤ 450 KB; 360 px without sideways scroll (spec §6).
- **Step-5 checks:** AC-09 on article pages, AC-10 with the real publish/replace actions and the search link on «page not found» are verified at roadmap step 5.
