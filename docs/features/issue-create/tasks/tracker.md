# Tracker — issue-create

> Status of every task in the epic. `implement` updates **Status** and **Step** after every
> subagent it runs (and commits them with the task), so this table shows where the run is right now.
> Status: `todo` · `in_progress` · `blocked` · `review` · `done`.
> Step: `SELECT` · `RED` · `GREEN` · `REFACTOR` · `GATE` · `REVIEW` · `COMMIT` (`—` before the task starts).
> A `blocked` row carries its reason in Step, e.g. `GATE — lint red after 3 retries`.

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| T1 | Declare the Issue tables in Drizzle, promote the staged create_issue migration with its down, add the seed helpers | migration | Pavlo | M | — | done | COMMIT |
| T2 | Add the Issue draft rules and the Cover input and output rules to issues/domain | domain | Pavlo | M | — | done | COMMIT |
| T3 | Add ConflictError with details to the shared errors and define the Admin ports of issues with in-memory fakes | app | Pavlo | M | — | done | COMMIT |
| T4 | Process Covers with sharp one at a time: header check by content, then upright sRGB WebP copies within the byte caps | infra | Pavlo | M | T2, T3 | done | COMMIT |
| T5 | Keep Cover copies as version-named files under COVERS_DIR with atomic writes, removal and a startup sweep | infra | Pavlo | M | T3 | done | COMMIT |
| T6 | Implement the Drizzle IssueStore writes with held-number and per-language uniqueness and the variant row lock | infra | Pavlo | L | T1, T3 | done | COMMIT |
| T7 | Implement the Drizzle IssueListReader: year headings, the open year's Issues with variants, a variant by id and the live Cover refs | infra | Pavlo | S | T1, T3 | done | COMMIT |
| T8 | Add the createIssue use case: collect every field and picture error, pre-check held numbers, process Covers, insert in one transaction | app | Pavlo | M | T2, T3 | done | COMMIT |
| T9 | Add the addVariant and replaceCover use cases with the files-then-database order and cleanup on refusal | app | Pavlo | M | T2, T3 | done | COMMIT |
| T10 | Add the delete rule to issues/domain and the deleteVariant use case that removes the Cover files after commit | app | Pavlo | S | T3 | done | COMMIT |
| T11 | Add the variant state to issues/domain and the listIssues use case producing the IssueList view | app | Pavlo | S | T3 | done | COMMIT |
| T12 | Wire the Admin use cases and the publish lock helper into the issues public API, run the Cover sweep at startup and log the Issue events | wiring | Pavlo | M | T4, T5, T6, T7, T8, T9, T10, T11 | done | COMMIT |
| T13 | Add the three upload route handlers that check the Admin session before reading the body and map results to the contract | ports | Pavlo | M | T12 | done | COMMIT |
| T14 | Add the guarded, never-cached Admin Cover route for list thumbnails of any variant | ports | Pavlo | S | T12 | done | COMMIT |
| T15 | Extend AdminForm to send to upload routes with fetch and build the CoverPicker that keeps a chosen picture across refusals | ui | Pavlo | M | — | done | COMMIT |
| T16 | Build the list of Issues (SCR-01) with IssueRow and VariantCell, and the «Номери» link on the Admin start page (SCR-07) | ui | Pavlo | M | T12 | done | COMMIT |
| T17 | Build the Create Issue form (SCR-02) on AdminForm with two CoverPickers sending to POST /admin/api/issues | ui | Pavlo | M | T13, T15 | done | COMMIT |
| T18 | Build the Add variant form (SCR-03) and the Replace Cover form (SCR-04) | ui | Pavlo | M | T13, T15 | done | COMMIT |
| T19 | Build the delete confirmation page (SCR-05) with the guarded deleteVariant server action | ui | Pavlo | S | T12 | done | COMMIT |
| T20 | Add the feature integration tests: nothing kept without a session, nothing public before publishing, and the create and list latency targets | tests | Pavlo | M | T13, T14, T16, T19 | done | COMMIT |
| T21 | Accept a phone JPEG with data after its end marker and flatten transparent PNGs onto white | infra | Pavlo | S | — | done | COMMIT |
| T22 | Make the startup Cover sweep refuse to empty COVERS_DIR and touch only variant-id folders | infra | Pavlo | S | — | done | COMMIT |
| T23 | Pin the FOR UPDATE row locks of delete and the publish lock with a test | tests | Pavlo | S | — | done | COMMIT |
| T24 | Add adminAction and adminRoute wrappers that never run the body without a session, and require them structurally | ports | Pavlo | M | — | done | COMMIT |
| T25 | Answer a malformed multipart body with the contract's 400, not a 500 | ports | Pavlo | S | T24 | done | COMMIT |
| T26 | Keep the typed fields after a refused send and show «choose the file again» on forms with a CoverPicker | ui | Pavlo | M | — | done | COMMIT |
| T27 | Forget the server's picture reason on a new choice, focus the error summary and tie the picker buttons to their label | ui | Pavlo | M | T26 | done | COMMIT |
| T28 | Disable «Скасувати» while deleting and refuse a delete whose last-variant warning no longer matches | ui | Pavlo | M | T24, T27 | done | COMMIT |
| T29 | Render the «Номери» link on the Admin start page with the Button link primitive | ui | Pavlo | S | — | done | COMMIT |
| T30 | Keep server-owned hidden fields on refill, and document and test the changed-meanwhile delete state | ui | Pavlo | M | — | todo | — |
| T31 | Make the structural guard test see every export form of an Admin entry point | tests | Pavlo | M | — | todo | — |
| T32 | Announce a picture-only refusal on the Add variant and Replace Cover forms and give focus a target | ui | Pavlo | S | — | todo | — |
| T33 | Pin AdminForm's refill wiring with a structural test | tests | Pavlo | S | T30 | todo | — |
| T34 | Bring creating an Issue with a ~10 MB Cover under the 5 s target | infra | Pavlo | M | — | todo | — |

**Total:** 34 tasks, ~27 person-days (S ≈ ½ day, M ≈ 1 day). T21–T29 are follow-ups from review 2026-11-29; T30–T34 from its round 2 ([review-2026-11-29-r2.md](../_review/review-2026-11-29-r2.md)).

**Partially satisfied (review 2026-11-29, F7):** AC-01 «go straight to uploading the articles» and AC-07 «replace the articles» — the VariantCell article actions render disabled until article-search builds SCR-06; tracked in [spec.md](../spec.md) §8.
