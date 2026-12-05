# Tracker — article-search

> Status of every task in the epic. `implement` updates **Status** and **Step** after every
> subagent it runs (and commits them with the task), so this table shows where the run is right now.
> Status: `todo` · `in_progress` · `blocked` · `review` · `done`.
> Step: `SELECT` · `RED` · `GREEN` · `REFACTOR` · `GATE` · `REVIEW` · `COMMIT` (`—` before the task starts).
> A `blocked` row carries its reason in Step, e.g. `GATE — lint red after 3 retries`.

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| T1 | Promote the three staged migrations and declare the seven tables in the issues, search and ingest schemas | migration | Pavlo | M | — | done | COMMIT |
| T2 | Add slug, tag key, article body and reading-order rules to issues/domain | domain | Pavlo | M | — | done | COMMIT |
| T3 | Add the question rule, passage cutting, result shaping and the Kyiv month to search/domain | domain | Pavlo | M | — | done | COMMIT |
| T4 | Add the OpenAI Embedder adapter and the feature's configuration values to env | infra | Pavlo | S | — | done | COMMIT |
| T5 | Read a .docx into a paragraph list with a capped unzip and an entity-free streaming XML parse | infra | Pavlo | M | — | done | COMMIT |
| T6 | Propose the split of a variant into articles from paragraph styles and formatting | domain | Pavlo | M | T5 | done | COMMIT |
| T7 | Model the preview document with its corrections, search-engine prefill and publish rules | domain | Pavlo | M | T2, T6 | done | COMMIT |
| T8 | Match a re-upload's articles to the published ones and count what publishing will replace | domain | Pavlo | S | T7 | done | COMMIT |
| T9 | Write a variant's article set in the publish transaction and read published articles, tags and counts | infra | Pavlo | M | T1, T2 | done | COMMIT |
| T10 | Resolve article addresses and read the article page, its end lists and search cards | infra | Pavlo | M | T1, T2 | done | COMMIT |
| T11 | Store passages, count monthly searches and keep the per-address minute window | infra | Pavlo | M | T1, T3 | done | COMMIT |
| T12 | Search by meaning and build passages through the search module, recording the question nowhere | app | Pavlo | M | T3, T4, T10, T11 | done | COMMIT |
| T13 | Upload a Word file into this session's preview and read the preview views | app | Pavlo | M | T1, T5, T6, T7, T8, T9 | done | COMMIT |
| T14 | Apply preview corrections and suggest tags through ingest use cases | app | Pavlo | S | T9, T13 | done | COMMIT |
| T15 | Publish a variant all-or-nothing under the variant lock, with the publish check | app | Pavlo | M | T9, T12, T13 | done | COMMIT |
| T16 | Receive the Word file in the guarded upload route handler | ports | Pavlo | S | T13 | done | COMMIT |
| T17 | Add the search link to the header, the configurable Subscribe call, the phone-order offer and search on «page not found» | ui | Pavlo | S | T4 | done | COMMIT |
| T18 | Build the search page (SCR-01) with ArticleCard | ui | Pavlo | M | T10, T12, T17 | done | COMMIT |
| T19 | Build the article page (SCR-02) with ArticleLinkList and its search-engine metadata | ui | Pavlo | M | T10, T17 | done | COMMIT |
| T20 | Build the upload page (SCR-08) and link it from the list of Issues | ui | Pavlo | M | T9, T16 | done | COMMIT |
| T21 | Build the preview page (SCR-09) with PreviewRow and its join / exclude actions | ui | Pavlo | M | T14, T20 | done | COMMIT |
| T22 | Build the preview article page (SCR-10) with TagInput and the match select | ui | Pavlo | M | T21 | done | COMMIT |
| T23 | Build the publish confirmation (SCR-11) and the publish notices on the list of Issues | ui | Pavlo | M | T15, T21 | done | COMMIT |
| T24 | Recompute the re-upload match marks and the removed list after every preview correction | domain | Pavlo | S | T8, T14 | done | COMMIT |
| T25 | Evict stale addresses from the minute window and read empty search limits as not set | infra | Pavlo | S | T4, T11 | done | COMMIT |

**Total:** 25 tasks, ~21.5 person-days (T24, T25 — review-2026-12-05 follow-ups) (S ≈ 0.5 d, M ≈ 1 d). 5 can start now (T1, T2, T3, T4, T5).
