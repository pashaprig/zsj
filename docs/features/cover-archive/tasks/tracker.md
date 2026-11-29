# Tracker — cover-archive

> Status of every task in the epic. `implement` updates **Status** and **Step** after every
> subagent it runs (and commits them with the task), so this table shows where the run is right now.
> Status: `todo` · `in_progress` · `blocked` · `review` · `done`.
> Step: `SELECT` · `RED` · `GREEN` · `REFACTOR` · `GATE` · `REVIEW` · `COMMIT` (`—` before the task starts).
> A `blocked` row carries its reason in Step, e.g. `GATE — lint red after 3 retries`.

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| T1 | Add issue-key and year parsing, label formatting and the sort key to issues/domain | domain | Pavlo | S | — | done | COMMIT |
| T2 | Map the language switch from Issue, article and year addresses to the other archive with a year hint | ui | Pavlo | S | T1 | done | COMMIT |
| T3 | Add listArchiveYear and resolveArchiveYear use cases over an ArchiveYearReader port | app | Pavlo | S | T1 | done | COMMIT |
| T4 | Add getIssuePage and getPublicCover use cases over IssuePageReader and CoverFiles ports | app | Pavlo | M | T1 | done | COMMIT |
| T5 | Implement publishedIn(language) and the Drizzle archive read repository with seed helpers | infra | Pavlo | M | T3, T4 | blocked | external — needs issue/issue_variant (issue-create) and article + published_at (article-search) tables |
| T6 | Implement the CoverFiles adapter: resolve (language, issue key) to the variant id and cover_version, read through the disk Cover store | infra | Pavlo | S | T4 | blocked | external — needs issue-create T5 (disk Cover store) and T7 (variant lookup) committed |
| T7 | Wire the four archive use cases into the issues public API and add SITE_URL to env | wiring | Pavlo | S | T5, T6 | todo | — |
| T8 | Build the IssueTile, YearSwitcher and SubscribeCall components | ui | Pavlo | S | T1 | done | COMMIT |
| T9 | Build the minimal localized «page not found» page with the archive link | ui | Pavlo | S | — | done | COMMIT |
| T10 | Build the archive root and archive year pages (SCR-01) with the year-hint redirect and alternates | ui | Pavlo | M | T7, T8, T9 | todo | — |
| T11 | Build the Issue page (SCR-02) with previous/next, Subscribe call and preview metadata | ui | Pavlo | M | T10 | todo | — |
| T12 | Serve public Covers through /covers/[lang]/[key]/[size] with a 60 s cache and ETag | ports | Pavlo | S | T7 | todo | — |
| T13 | Add the render-publish-render freshness test and the 600-issue latency test | tests | Pavlo | S | T11, T12 | todo | — |
| T14 | Add Playwright and the 360 px e2e check for the archive year page and the Issue page | tests | Pavlo | M | T11 | todo | — |

**Total:** 14 tasks, ~9.5 person-days (S ≈ 0.5 d, M ≈ 1 d). 6 can start now (T1–T4, T8, T9); T5/T6 wait on issue-create and article-search.
