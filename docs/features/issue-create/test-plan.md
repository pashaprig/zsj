---
status: Draft
owner: "Pavlo"
reviewers: ["Pavlo"]
updated_at: "2026-11-29"
feature_size: "M"
---

# Test plan — issue-create

The Admin creates an Issue (year + one number or a double number) with one or both Language variants and a Cover each, adds the missing variant later, replaces a Cover, deletes an unpublished variant or Issue; nothing reaches Readers before article-search publishes the variant's articles. Upstream: [spec.md](spec.md) §5–§6.1 · [sad.md](sad.md) §6 · [ux-flows.md](ux-flows.md) · [screens.md](screens.md) · [data-model.md](data-model.md).

## Levels

| Level | Scope | Strategy (generic — no tool names) |
|---|---|---|
| Unit | Pure rules in `issues/domain`: the Issue draft (year range 2002…next year, number 1–24 or two consecutive numbers, ≥1 language), the issue key («2026-07-08») parse/format, the Cover rules (type by content, 10 MB, 600–6 000 px), the list ordering (double issue at its higher number). | In-memory, no I/O. |
| Integration | The `issues` use cases against the real database and the real Cover store on disk; the upload route handlers and server actions against the same; the public read side of Covers and Issues. | Ephemeral real dependency: a fresh in-process Postgres (with all migrations) per test file + a temporary Covers directory per test. No mocked datastore. |
| Contract | The Admin upload routes' request/response shapes and the delete action's result against `contracts/openapi.yaml` — success bodies and the `{ error: { code, message, details } }` refusals. | Validate real responses from the route handlers against the agreed contract; no hand-rolled stubs. |
| E2E | <!-- N/A: every critical user story here is a UI flow — covered by E2E-through-UI below; API-level flows are covered by Integration + Contract. --> | — |
| Load | Numeric §6 NFRs: create latency, list latency, worst-case Cover processing on the 1 GB server. | The load tool already in your repo, or e.g. k6 or Locust. |
| Component | `CoverPicker`, `AdminForm` (fetch + 401 + draft without files), `VariantCell`, `IssueRow`, the SCR-02…SCR-05 form states. States come from [screens.md](screens.md). | Render in a component harness; assert output + behaviour, no full app boot. |
| Visual-regression | <!-- N/A: the design canon and graphic design are built last for all features together (project plan); baselines taken now would churn. Revisit after design-system. --> | — |
| E2E-through-UI | The ux-flows paths US-01 (create), US-02 (add the other variant), US-05 (delete with confirm / cancel), driven through the real Admin pages. The other ACs are covered below the UI (integration, component). | The flow exercised through the rendered UI against an ephemeral database and a temporary Covers directory. |

## AC coverage

| AC (spec.md §5) | Test name (intent-based) | Level | Expected outcome |
|---|---|---|---|
| AC-01 | creating a new Issue stores it with its variant and Cover in the state «no articles yet» | integration | One Issue №11/2026, one Russian variant, unpublished, its two Cover copies on disk |
| AC-01 | Admin creates an Issue and lands on the list at it, with a way to upload its articles | e2e-through-UI | SCR-01 success notice, row «№11, 2026» with the thumbnail and «no articles yet», «upload articles» leads to the article upload page |
| AC-02 | year, number and language rules reject a bad draft and name the field | unit | Each bad value (year 2001 / next year + 1 / missing, number 0 / 25 / «7–9» / «8–7» / missing, no language) is refused with its field and rule; «7–8» and «24» pass |
| AC-02 | a refused create keeps every field and every chosen picture | component | Field messages under each field and in the top notice; inputs and both chosen pictures unchanged |
| AC-02 | a refused create stores nothing | integration | No Issue, no number row, no file in the Covers directory |
| AC-02 | a field refusal matches the agreed error shape | contract | Refusal body lists the wrong fields as the contract defines |
| AC-03 | Cover rules accept JPEG / PNG / WebP by content and refuse the rest with a reason | unit | A renamed text file or vector picture is refused as «not JPEG, PNG or WebP»; > 10 MB, longer side < 600 or > 6 000 px each refused with its own reason |
| AC-03 | processing real sample pictures accepts CMYK JPEG and refuses an unreadable one | integration | CMYK JPEG accepted and converted; truncated file refused as unreadable; nothing stored |
| AC-03 | a rejected replacement keeps the current Cover | integration | Variant's Cover version and files unchanged after a refused replace |
| AC-03 | a rejected picture shows its reason while the other picture and the form stay | component | Only the rejected `CoverPicker` is emptied with its reason; the other picker and the fields keep their values |
| AC-04 | the same Issue sent twice at once is created once | integration | Two concurrent creates of №11/2026 → exactly one Issue; the other is refused as «already exists» |
| AC-04 | a double issue holds both its numbers | integration | With №7–8/2026 existing, №7 and №8 are refused naming «№7–8»; with №7 existing, №7–8 is refused naming «№7» |
| AC-04 | a refused duplicate applies its picture nowhere | integration | No file written for the refused form; the existing Issue's Covers unchanged |
| AC-04 | the duplicate refusal matches the agreed error shape | contract | Refusal carries the key of the Issue that holds the number |
| AC-04 | the create button sends once and the duplicate notice offers to open the existing Issue | component | While pending, button and fields are disabled; on refusal the notice links to the existing Issue in the list |
| AC-05 | adding the missing variant leaves the other one unchanged | integration | Issue has both variants; the Russian one's state and Cover version unchanged; the Ukrainian one «no articles yet» |
| AC-05 | a single-variant Issue of any year is complete and its missing language is neutral | integration | A Russian-only Issue of 2015 is accepted; its published variant is readable publicly; no public read mentions the other language |
| AC-05 | Admin adds the other variant from a «no variant» cell | e2e-through-UI | SCR-01 → «add variant» → SCR-03 → back at the Issue with both cells |
| AC-06 | a second variant in the same language is refused | integration | Second Russian variant (also two concurrent adds) → one variant; refused as «one variant per language» |
| AC-06 | the add form for a taken language offers to replace its Cover | component | Conflict notice with a link to replace that variant's Cover; no picker shown |
| AC-07 | the list groups by year newest first and orders numbers newest first, a double issue at its higher number | unit | №9, №7–8, №6 sort as 9, 7–8, 6; years descending |
| AC-07 | the list reads only the open year's rows and the state and article count per variant | integration | Closed years return headings only; each variant reports «no variant» / «no articles yet» / published with its count; an open preview does not change the state |
| AC-07 | a variant cell renders its state with exactly its actions | component | «no variant» → add; «no articles yet» → upload, replace, delete; published → replace articles, replace Cover, no delete; missing thumbnail → alt text, actions stay |
| AC-07 | the list page loads thumbnails of the open year only | integration | Rendered list of a closed year contains its heading link and no thumbnail addresses; following the link renders that year open with its thumbnails |
| AC-08 | replacing a Cover discards the old copies and serves the new one at the old address | integration | New Cover version; old files gone; a request for the old Cover address leads to the new Cover; articles and their addresses unchanged |
| AC-08 | a replaced published Cover reaches Readers within one minute | integration | Public Cover responses allow caching for at most 1 min; right after the replace, the public Cover address serves the new copy |
| AC-09 | deleting the last unpublished variant deletes the Issue and frees its key | integration | Issue, numbers, variant and Cover files gone; №12/2026 can be created again; an unfinished preview is discarded |
| AC-09 | deleting one unpublished variant keeps the published one | integration | Only that variant and its Cover gone; the published variant untouched |
| AC-09 | Admin confirms or cancels a delete | e2e-through-UI | SCR-05 last-variant warning → confirm → Issue gone; cancel → nothing changed |
| AC-10 | a variant with published articles cannot be deleted | integration | Delete of a published variant or of its Issue is refused; nothing changes |
| AC-10 | a delete racing a publish never deletes a variant that ends up published | integration | Delete and publish of the same variant run concurrently → either delete wins and publish is refused, or publish wins and delete is refused; never both |
| AC-10b | publishing the preview of a deleted variant is refused | integration | Preview of a deleted variant → publish refused «variant no longer exists»; no article public, also after the same key was recreated |
| AC-11 | nothing of an unpublished variant is readable publicly | integration | Archive and Issue reads exclude it; its public Issue address and Cover address answer «not found» in both languages; publishing the Ukrainian variant reveals nothing of the Russian one |
| AC-12 | every Admin action and the list refuse without a session and keep no file | integration | Create, add, replace (upload routes), delete (action), the list page and the Admin Cover route all refuse without a valid session; database and Covers directory unchanged |
| AC-12 | a session refusal matches the agreed error shape | contract | Upload routes answer the contract's unauthorised error, no Admin data in the body |
| AC-13 | an expired session while sending keeps nothing and refills the form without pictures | component | On session end the form stores year, number, languages — never a file — and after sign-in refills them with the «choose the file again» notice and empty pickers |
| AC-13 | a create sent after the session expired creates nothing and keeps no file | integration | Upload route with an expired session refuses as session ended; no Issue, no file in the Covers directory |

## Edge cases / error paths

Every error / authorization AC (AC-02, AC-03, AC-04, AC-06, AC-10, AC-10b, AC-11, AC-12, AC-13) has its own rows above. Additional boundary and failure cases the spec, SAD and screens imply:

- Year exactly 2002 and exactly next year → accepted; 2001 and next year + 1 → refused (AC-02 boundary).
- Number «24», «23–24» → accepted; «24–25», «7–7», «7-8» written with a hyphen or en dash → the agreed parse (both dash forms accepted, equal numbers refused).
- Cover exactly 10 MB, longer side exactly 600 and exactly 6 000 px → accepted; one byte / one pixel over → refused (AC-03 boundary).
- A phone photo stored sideways → copies turned upright; copies carry no picture metadata (§6 Cover size).
- Copies within ≤ 300 KB (full) and ≤ 60 KB (thumbnail) on the sample pictures, WebP, at most 1 600 / 560 px on the longer side (§6, ADR-0004).
- A file name with path parts («../../x.jpg») → stored under the variant id + version only, never the given name (§6.1).
- Add variant to an Issue deleted meanwhile → «this Issue no longer exists», nothing added.
- Replace or delete a variant deleted meanwhile → «this variant no longer exists», nothing changed.
- Request body over the size limit → refused as too large, nothing stored.
- Cover store write fails after the database insert → no Issue left without its Cover (the create is rolled back or the files are cleaned up).
- Cover file missing on disk for an existing variant → Admin thumbnail shows its fallback; replacing the Cover fixes it.
- Admin list with no Issues → «no Issues yet» with «create an Issue».

## Test data

- Seed strategy: the builders from [data-model.md](data-model.md) §Test fixtures — `seedIssue(db, { year, numbers, variants })` for single cases and conflict mixes, `seedIssueScale(db)` for 600 Issues (2002–2026, Russian-only before 2022, some double issues). Sample pictures (JPEG, CMYK JPEG, PNG, WebP, sideways phone photo, truncated file, renamed text file, vector picture, 6 000 × 6 000 PNG, sizes at the 10 MB / 600 / 6 000 px boundaries) are fixtures kept beside the tests; oversized ones are generated at test time, not committed.
- Integration dependency: an ephemeral real dependency — a fresh in-process Postgres with all migrations (`createTestDb()`), plus a temporary Covers directory. NOT a mocked store. E2E-through-UI runs the built app against the same kind of throwaway database and directory.
- Cleanup boundary: per-test — a new database per test file and rows seeded per test; the temporary Covers directory is created per test and removed after it. E2E-through-UI: per-suite database and directory, each scenario using its own year/number keys so scenarios stay independent.

## NFR validation (load)

- **Create latency** (p95 ≤ 5 s, Cover up to 10 MB) → scenario: one Admin creating Issues with a 10 MB sample picture, 20 sequential creates, then 2 concurrent creates for 2 min; assert p95 from send to the list showing the Issue ≤ 5 s.
- **List latency** (p95 ≤ 1 s, 600 Issues) → scenario: database seeded with `seedIssueScale`, 50 opens of the list over 1 min; assert p95 from opening to the newest year shown with its Covers ≤ 1 s.
- **Worst-case Cover processing** (public article page p95 ≤ 500 ms, no restart, no out-of-memory on 1 GB) → scenario: while 10 req/s hit a public article page for 2 min, the Admin uploads the 6 000 × 6 000 PNG (≤ 10 MB) 5 times in a row; assert article page p95 ≤ 500 ms, the app process never restarts, memory stays under the 1 GB limit.
- **Cover replacement reaching Readers** (≤ 1 min) → covered by the AC-08 integration row (cache lifetime ≤ 1 min) plus the spec's manual check on the VPS, not a load test.
- **Cover durability** and **Admin availability** (0 Covers lost, 99% monthly) → operational checks (post-deploy smoke, uptime check), owned by roadmap step 6 (deploy) — not load tests.

## CI placement

- On every PR: unit, component, contract, integration (the in-process database keeps them fast).
- On schedule / pre-release: e2e-through-UI and the load scenarios; the worst-case processing scenario on the VPS before launch.
