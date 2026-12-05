---
status: Draft
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-12-05"
feature_size: "L"
---

# Test plan — article-search

A Reader searches the paper's articles by meaning on the Ukrainian or Russian version (up to 10 cards, an honest «nothing found», the one-way uk→ru fallback, limits that never record the question) and reads each article at one permanent address with «More from this issue», «Similar articles», the Subscribe call and the phone-order offer; the Admin uploads a variant's Word file, corrects the proposed split, tags and describes every article, and publishes or replaces the variant all-or-nothing. Upstream: [spec.md](spec.md) §5–§6.1 · [sad.md](sad.md) §6, §10 · [ux-flows.md](ux-flows.md) · [screens.md](screens.md) · [data-model.md](data-model.md) · [contracts/openapi.yaml](contracts/openapi.yaml).

## Levels

| Level | Scope | Strategy (generic — no tool names) |
|---|---|---|
| Unit | Pure rules: `search/domain` (question rule 1–200 characters with some text, passage cutting, result shaping — best passage per article, the bar, ≤ 10, uk→ru fallback, the minute window and the monthly count rule, the Kyiv month), `issues/domain` (slug transliteration ≤ 60 at a whole word + suffix, tag key, body blocks, «More from this issue» and «Similar articles» order), `ingest/domain` (split proposal, preview corrections, search-engine prefill, publish rules, re-upload matching). | In-memory, no I/O. |
| Integration | The `issues`, `search` and `ingest` use cases against the real database (articles, tags, address register, passages with vectors, monthly count, previews); the DOCX reader and the split on the sample variant file; the upload route handler and server actions; the public search and article page reads. | Ephemeral real dependency: a fresh in-process Postgres with pgvector and all migrations per test file (`createTestDb()`); the fake `Embedder` (`createFakeEmbedder()`) instead of the paid provider — tests never hit the network. No mocked datastore. |
| Contract | The Word upload route (`uploadVariantFile`) — success body and the `{ error: { code, message } }` refusals — against `contracts/openapi.yaml`. | Validate real responses from the route handler against the agreed contract; no hand-rolled stubs. |
| E2E | <!-- N/A: owner decision 2026-12-05 (plan-tests) — the owner checks the flows by hand on the running app; every AC is covered at Unit / Integration / Contract / Component. --> | — |
| Load | Numeric §6 NFRs: search p95, article page p95, preview time, publish time without slowing public pages. | The load tool already in your repo, or e.g. k6 or Locust. |
| Component | `ArticleCard`, `ArticleLinkList` («show all»), `SubscribeCall` + phone-order offer, the search form states, `PreviewRow`, `TagInput`, the match select, the upload form, the publish confirmation. States come from [screens.md](screens.md). | Render in a component harness; assert output + behaviour, no full app boot. |
| Visual-regression | <!-- N/A: the design canon and graphic design are built last for all features together (project plan); baselines taken now would churn. Revisit after design-system. --> | — |
| E2E-through-UI | <!-- N/A: owner decision 2026-12-05 (plan-tests) — the owner walks the ux-flows paths US-01…US-10 by hand on the running app. --> | — |

## AC coverage

| AC (spec.md §5) | Test name (intent-based) | Level | Expected outcome |
|---|---|---|---|
| AC-01 | result shaping keeps the best passage per article, closest first, at most 10 | unit | Several passages of one article → one result carrying its best passage as the Excerpt; 12 articles above the bar → the 10 closest, in order of closeness |
| AC-01 | a search on the Ukrainian version returns cards of published Ukrainian-variant articles | integration | Up to 10 cards, closest first, each with title, Excerpt, the variant's Cover address, issue number and year, and the article's current address |
| AC-01 | the results page shows the cards and one Subscribe call | component | Each `ArticleCard` shows title, Excerpt, Cover, «№11 · 2026»; exactly one Subscribe call on the page, none on the cards |
| AC-02 | the question rule accepts 1–200 characters with some text and refuses the rest | unit | Empty, only spaces, only punctuation and 201 characters refused; 1 letter and exactly 200 characters accepted |
| AC-02 | a refused question makes no paid call and is not counted | integration | No call to the `Embedder`; this month's search count and the address's minute window unchanged |
| AC-02 | a refused question shows the rule and keeps what was typed | component | Message «from 1 to 200 characters of text» under the field; the field keeps the typed text; no cards shown |
| AC-03 | search turns unavailable when the provider fails or times out | integration | `Embedder` failure or timeout → «unavailable» result; no cards; the question is not recorded |
| AC-03 | search turns unavailable when the monthly limit is reached, without a paid call | integration | Count at the configured limit → «unavailable», no `Embedder` call, count not incremented; the archive, Issue and article pages still answer normally |
| AC-03 | publishing does not count toward the monthly limit and is never blocked by it | integration | With the count at the limit, a publish succeeds and the count stays unchanged |
| AC-03 | the unavailable state offers the archive | component | «Search is temporarily unavailable» notice with a link to the archive; the question stays in the field |
| AC-03b | the minute window allows 20 searches per address and refuses the 21st | unit | 20 within a minute pass, the 21st refused; after the minute passes the address searches again; IPv6 addresses of one home-network block share one window |
| AC-03b | a 21st search is refused without a paid call while another address still searches | integration | 21st search from one address → «too many searches», no `Embedder` call, monthly count unchanged; a search from another address succeeds |
| AC-03b | the too-many-searches state asks to try again in a minute | component | «Try again in a minute» notice; the question stays in the field; no cards |
| AC-03b (query rule) | the question is recorded nowhere after a search | integration | After a search with the marker question, no text or jsonb column of any table contains it, and the logs captured during the search do not contain it (a limit hit is logged without the question) |
| AC-03b (query rule) | the search page is never cached and keeps the question in its address | integration | The search response forbids caching; the question travels as the `q` part of the page address, so the results can be reopened |
| AC-04 | articles under the similarity bar are cut, never shown as filler | unit | All passages below the configured bar → no result in either language |
| AC-04 | a question nothing answers returns «nothing found» in both languages | integration | «ремонт автомобіля» against seeded health articles → empty result, also after the Russian fallback; no card |
| AC-04 | «nothing found» shows the archive link and the Subscribe call and not the question as a title | component | «Nothing found» notice, archive link, one Subscribe call, no cards; the page title does not repeat the question |
| AC-05 | the fallback runs only on the Ukrainian version and only when no Ukrainian article passes the bar | unit | uk with no uk result → ru results marked as fallback; uk with ≥ 1 uk result → no ru results; ru → never uk results |
| AC-05 | a Ukrainian-version search with only Russian answers returns Russian-variant cards with Russian addresses | integration | Cards of Russian-variant articles only, marked as fallback, each linking to its one address on the Russian version (`/ru/...`); the same vector is reused (one `Embedder` call) |
| AC-05 | a Russian-version search only ever returns Russian-variant articles | integration | With a closer Ukrainian-variant article seeded, a search on the Russian version returns only Russian-variant cards |
| AC-05 | fallback results sit under the notice that they are in Russian | component | Notice «nothing found in Ukrainian, these articles are in Russian» above the cards |
| AC-06 | the article page read returns full text with paragraphs and sub-headings, Cover, issue number and year | integration | Body blocks in order (paragraph / sub-heading), the variant's Cover address, «№11 · 2026»; text rendered as plain text |
| AC-06 | the article page ends with the Subscribe call and the phone-order offer | component | Subscribe call and «order the whole issue by phone» with the configured number at the end of the text; without a configured number the offer is not shown; markup in the article text is shown as text, never run |
| AC-07 | an address that never existed or whose article was removed answers «page not found» | integration | Unknown slug, unknown issue key and a slug whose article was removed by a re-upload → not found, in both languages |
| AC-07 | «page not found» offers search and the archive in the site's language | component | Search link and archive link; Ukrainian texts at the root, Russian under `/ru` |
| AC-08 | «More from this issue» lists the 10 following articles in paper order, wrapping to the start | unit | For article 75 of 78 → 76, 77, 78, 1 … 7; «show all» → every other article of the variant in paper order; a 1-article variant → empty |
| AC-08 | «Similar articles» ranks by shared tags, then newer issue, at most 5, from other issues only | unit | Articles sharing 2 tags before those sharing 1; among equals the newer issue first; articles of the same issue excluded; 6 candidates → 5 |
| AC-08 | the article page reads both lists from published Russian-variant articles | integration | For a «Бронхит» article of Issue №11 (ru): 10 following articles of the variant; up to 5 similar ones from other published Russian variants sharing a tag; empty lists come back empty |
| AC-08 | an empty list is not displayed and «show all» expands the list | component | `ArticleLinkList` with no items renders nothing; «show all» reveals every other article of the variant in paper order |
| AC-09 | the end lists never mix Language variants and never list the article itself | integration | Seed mixing uk and ru variants of the same Issues sharing tag keys → every listed article belongs to a Ukrainian variant; the open article is in neither list |
| AC-10 | uploading a variant's Word file stores this session's preview in paper order | integration | Sample file → preview with each article's title, beginning of text and length in paper order; no article, passage or address row written; the variant still has no published articles |
| AC-10 | a new upload replaces the variant's preview and the preview ends with its session | integration | Second upload → one preview row for the variant, the new one; signing out or session expiry deletes the preview |
| AC-10 | the sample variant's split matches at least 90% of the titles | integration | Reading and splitting the sample Russian variant of Issue №11 → ≥ 90% of the expected article titles found before corrections (spec §6 split accuracy) |
| AC-10 | the split proposal finds titles, two-paragraph titles, rubric labels and fragments from paragraph styles | unit | Paragraph lists built in the test → titles found by style and formatting, a two-paragraph title joined into one, a rubric label attached to its article, cover teaser lines proposed as a fragment |
| AC-11 | corrections join, split at a paragraph, edit title or text, and exclude a fragment | unit | Each correction applied to a preview document gives the expected article list; the excluded fragment and the removed text never reach the publish input |
| AC-11 | a correction is saved at once and a stale page cannot overwrite a newer preview | integration | A correction server action stores the new document and version; a correction sent with an older version is refused as «the preview changed», the stored preview unchanged |
| AC-11 | preview rows offer join and exclude and show the corrected list | component | `PreviewRow` shows title, beginning of text, length and its join / exclude actions; the first row offers no join |
| AC-12 | each rejected file is refused with its own reason and nothing changes | integration | Over 10 MB (refused before the body is read), an older .doc / .rtf / .odt (re-save as .docx), an unreadable .docx and a .docx with no titles → each refused with its reason; no preview written or replaced, published articles untouched |
| AC-12 | a refused upload matches the agreed error shape | contract | Refusal body `{ error: { code, message } }` with the code the contract defines for each reason |
| AC-12 | the upload form shows the reason and lets the Admin pick another file | component | The reason is shown on the upload page; the form is ready for another file |
| AC-13 | the publish check names the articles with no tag | unit | Preview with untagged articles → blocked, listing exactly those articles |
| AC-13 | publishing a preview with an untagged article publishes nothing | integration | Publish refused naming the articles; no article public; the preview kept |
| AC-13b | tag keys ignore letter case and extra spaces and keep the first spelling | unit | «Бронхит», «БРОНХИТ» and « бронхит » give one key; the shown spelling is the first saved one; an issue number is never proposed as a tag |
| AC-13b | a rubric label becomes the article's tag in the proposed preview | unit | An article under the «БРОНХИТ» rubric label carries the tag «БРОНХИТ» and passes the tag check without action; the Admin can remove or replace it |
| AC-13b | tag suggestions come only from published tags of the same language | integration | Typing «бр» on a Russian variant suggests Russian-variant tags in their first spelling; a Ukrainian tag with the same key is never suggested; publishing a known tag in another spelling reuses the existing tag |
| AC-13b | the tag input adds, removes and suggests tags | component | `TagInput` shows suggestions while typing, adds a tag on choice or Enter, removes one on its button; tags appear nowhere on public pages |
| AC-14 | publishing makes all articles readable, searchable and listed at once | integration | After publish: every article resolves at its address, appears in search and in «More from this issue»; the variant is marked published; the result reports N articles; the preview is deleted |
| AC-14 | a publish that fails at any step leaves Readers' view unchanged and keeps the preview | integration | Failure injected in the `Embedder` and after each write step of the transaction (articles, tags, addresses, passages, published mark) → no article of this upload public, earlier published state intact, the preview with its corrections and tags still there |
| AC-14 | the list of Issues tells the Admin how many articles were published | component | Notice «N articles published» at the Issue; on failure the preview shows «publishing failed» with retry |
| AC-15 | re-upload matching pairs new articles with published ones by title, then place in the paper | unit | Same title → matched; changed title in the same place → matched; new or dropped articles → unmatched; one published article never matched twice |
| AC-15 | a re-upload preview warns how many articles will be replaced and marks changed texts | integration | Preview of an already published 78-article variant reports «replaces 78 articles»; matched articles carry the old tags and search-engine fields; those whose text differs are marked |
| AC-15 | a replacement keeps matched articles' tags and fields, redirects renamed ones and removes unmatched ones | integration | Matched → new title and text, old tags and search-engine fields; renamed → old address leads to the new one; unmatched → removed, its address «page not found»; no passage of the old upload left in search |
| AC-15 | the Admin can correct a match and the confirmation names the replacement | component | Match select lists the published articles and refuses one already matched to another new article; the confirmation step states how many published articles will be replaced |
| AC-15b | slugs transliterate per language, cut at a whole word to 60 characters, and take a free suffix | unit | «Як знизити тиск» → `yak-znyzyty-tysk`; long titles cut at a whole word ≤ 60; a taken slug gets the next free suffix |
| AC-15b | same-title articles get distinct addresses and a published address is never reused | integration | Two «БРОНХИТ» letters → two addresses; after a removal and a later same-title article, the new article gets a new address and the removed one stays «page not found»; a renamed article's old address still leads to it |
| AC-16 | every Admin article action refuses without a session and changes nothing | integration | Upload route, every correction and suggestion action, publish, and the upload / preview / preview article / confirmation pages refuse without a valid Admin session; no preview, article or passage changed |
| AC-16 | the upload route refusal without a session matches the agreed error shape | contract | Unauthorised error body as the contract defines, with no Admin data |
| AC-16 | unpublished preview articles are never visible to Readers | integration | With a published variant and another variant that has only a preview: search, article addresses, «More from this issue», «Similar articles» and the Issue page show nothing of the preview |
| AC-17 | an upload for a missing Issue or variant is refused with the create-first instruction | integration | Upload page and route for Issue №12 that does not exist, or whose Ukrainian variant does not exist → refused «create the Issue and its variant with a cover first»; nothing stored |
| AC-17 | the missing-variant refusal matches the agreed error shape | contract | Not-found error body as the contract defines |
| AC-18 | the article address is built from the issue key and the transliterated title | unit | Issue №11/2026 → `2026-11`, №3 → `2026-03`, №7–8 → `2026-07-08`; never an internal id |
| AC-18 | an article answers only at its one address on its language's version | integration | A Russian-variant article opens at `/ru/archive/2026-11/<slug>` and is «page not found» at the root; a Ukrainian-variant one the other way round; the same address opens the same article for everyone |
| AC-18 | article pages are open to search engines and search pages are not | integration | Article page metadata allows indexing; the search page (results, «nothing found», refusals) asks search engines not to list it |
| AC-19 | the search-engine title and description are prefilled within the limits | unit | Title = article title + the paper's name, the name dropped first when over 70; description = first sentences cut at a whole word ≤ 160; prefill always passes the AC-20 limits |
| AC-19 | published search-engine fields and the Cover are what the article page tells search engines and link previews | integration | Article page metadata carries the Admin's edited title and description and the variant's Cover as the preview image |
| AC-20 | the publish check refuses an empty or too long search-engine field | unit | Title empty / 71 characters and description empty / 161 characters → refused naming the article and field; 70 and 160 pass |
| AC-20 | a preview with a field out of limits publishes nothing and names the field | integration | Publish refused naming the article and the field; no article public; the preview kept |
| AC-20 | the preview article shows the field limit under the field | component | Error under the search-engine title or description with «1 to 70» / «1 to 160» characters; the typed value kept |

## Edge cases / error paths

Every error / authorization AC (AC-02, AC-03, AC-03b, AC-07, AC-12, AC-13, AC-16, AC-17, AC-20) and the failure branch of AC-14 have their own rows above. Additional boundary and failure cases the spec, SAD and screens imply:

- Question of exactly 1 and exactly 200 characters → searched; 201 → refused; a question of letters in the other alphabet («давление» on the Ukrainian version) → searched in Ukrainian first, as the site version decides the language (AC-02, AC-05 boundary).
- The 20th search in a minute → served; the 21st → refused; the window resets after one minute and after a restart (accepted debt, ADR-0005).
- Monthly count one below the limit → this search served and counted; the next one → «unavailable»; a new calendar month (Kyiv time) → the count starts again.
- Two searches racing at the last free monthly slot → exactly one counted and served, the other «unavailable».
- Question with markup or script text → shown back in the field as plain text, never run (§6.1 injection).
- Upload exactly 10 MB → accepted; one byte over → refused before the body is read (AC-12 boundary).
- A .docx that unpacks to far more than its size (zip bomb) or carries XML entity declarations → refused as unreadable, the process keeps serving public pages (ADR-0003 capped unzip, entity-free parse).
- A file renamed to `.docx` that is not a Word document → refused as not .docx (detected by content, not by name).
- Upload or publish for a variant deleted meanwhile → «this variant no longer exists», nothing published (Flow 2, Flow 6).
- The preview changed in another tab or by a new file → the stale page's correction or publish is refused as «the preview changed», nothing overwritten.
- Session ended between opening the preview and publishing → refused as session ended; the preview is gone with the session (AC-10).
- A title of only non-letters or one that transliterates to nothing → still gets a readable, non-empty slug (fallback word + suffix); never an internal id.
- Re-upload where a new article's title matches two published ones → matched by place in the paper; the Admin can change the match; an earlier article already matched elsewhere cannot be chosen twice.
- Re-upload that renames an article back to an older title of its own → its address register keeps one row per slug; no address leads to two articles.
- A variant with exactly 1 article → «More from this issue» not displayed; an article with no tag shared outside its issue → «Similar articles» not displayed.
- Phone number not configured → the phone-order offer is not shown; subscription address not configured → the Subscribe call leads to the «Subscription» page (spec §8 defaults).
- A Cover file missing on disk for a published variant → cards and the article page show their fallback, the page still answers.

## Test data

- Seed strategy: the builders from [data-model.md](data-model.md) §Test fixtures — `seedIssue(db, …)` for Issues and variants, `seedArticles(db, { variantId, language, articles })` for published articles with tags, addresses and passages embedded by the fake `Embedder`, `seedPreview(db, { variantId, sessionId, document })` with the session helper for previews. The visibility mix for AC-16 is a published variant plus a variant with only a preview; the replacement scenarios (matched, renamed, unmatched, same-title) are built from `seedArticles` followed by the publish use case; the leak check uses a fixed marker question («test-marker-question-7f3a»).
- The fake `Embedder` returns deterministic vectors chosen per test text, so «close», «under the bar» and «only Russian matches» are arranged on purpose; a failing / slow variant of it drives AC-03 and the AC-14 failure rows. The similarity bar and the monthly limit are set per test through configuration.
- Word files: the sample Russian variant of Issue №11 is the split-accuracy fixture (never seeded into the database); small .docx files for each split pattern and each AC-12 reason (legacy .doc / .rtf / .odt, unreadable, no titles, entity declarations, zip bomb) are built in the test or kept beside it; the oversized file is generated at test time, not committed. No fixture uses a real-looking name, address, e-mail or phone number.
- Integration dependency: an ephemeral real dependency — a fresh in-process Postgres with pgvector and all migrations (`createTestDb()`). NOT a mocked store. The minute window is the in-memory implementation itself, created fresh per test.
- Cleanup boundary: per-test file — a new database per test file and rows seeded per test; the minute window and any captured logs are reset per test, so runs are independent.

## NFR validation (load)

Run before launch on the VPS (and after a tuning that touches search or publish), against the production configuration with a seeded copy of the 2026 variants. Searches call the paid provider: each run is counted against the monthly limit, so it stays a few hundred searches.

- **Search latency** (p95 ≤ 1.5 s, submit to results shown) → scenario: 2 req/s of distinct questions from the owner's 20-question set for 3 min, spread over 10 addresses so the per-address limit is not hit; assert search p95 ≤ 1.5 s and no «unavailable» answers.
- **Article page latency** (p95 ≤ 500 ms) → scenario: 10 req/s across 50 published article addresses for 3 min; assert article page p95 ≤ 500 ms, error rate 0%.
- **Preview of a variant** (≤ 30 s for a Word file up to 10 MB) → scenario: one Admin uploads the sample variant file and a 10 MB variant file 3 times each, one at a time; assert every preview is shown within 30 s and the process memory stays within the server limit.
- **Publishing a variant** (≈ 80 articles ≤ 2 min, public pages not slowed) → scenario: while 10 req/s hit article pages and 1 req/s hits search, the Admin publishes the sample variant (≈ 80 articles) 3 times; assert each publish completes within 2 min, article page p95 stays ≤ 500 ms and search p95 ≤ 1.5 s during it.
- **Search usage limit per address** and **site-wide search spend** → rules covered by the AC-03 and AC-03b unit and integration rows; spend checked on the provider dashboard monthly — not load tests.
- **Split accuracy** (≥ 90% on the sample) → the AC-10 integration row on the sample file — not a load test.
- **Search relevance** (≥ 16 of 20) → the owner's spot-check before launch and after each tuning (spec §6) — manual, not an automated test.
- **Availability** (99% monthly) → the uptime check on the VPS, owned by roadmap step 6 (deploy) — not a load test.

## CI placement

- On every PR: unit, component, contract, integration (the in-process database and the fake `Embedder` keep them fast and offline), including the sample-file split accuracy test.
- On schedule / pre-release: the four load scenarios on the VPS before launch and after a tuning of search or publish; the owner's 20-question relevance check and the hand walk of the ux-flows paths before launch.
