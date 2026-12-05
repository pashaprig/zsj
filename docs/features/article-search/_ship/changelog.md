# Changelog — article-search

## article-search — search the paper by meaning, read articles on their own pages, publish an issue from its Word file

**What:** Readers can now ask the newspaper a question in their own words. Results show:
- up to ten articles;
- for each article, its best-matching excerpt and its issue's cover, number and year;
- a Subscribe call.

When nothing is close enough, the site says so honestly and points to the archive. A Reader on the Ukrainian site who gets no
Ukrainian match is shown Russian articles, under a notice that they are in Russian. The Russian site only ever shows Russian
articles.

Each article has its own public page with a readable address. The page shows:
- the full text;
- «More from this issue» and «Similar articles» (articles from other issues that share a tag);
- a Subscribe call and the offer to order the whole issue by phone.

Search engines can find the page, and a shared link shows the cover.

In the Admin area, the Admin uploads a Language variant's Word file (.docx) and gets a preview of the split into articles. The site
proposes the split from the titles' formatting. The Admin can correct it: join, split, exclude, edit a title or the text. The Admin
then gives every article at least one tag, checks the search-engine title and description, and publishes the whole variant in one
step. A new file for a published variant replaces its articles. Each new article is matched to its earlier version, so its address
and tags carry over.

**Why:** Readers could not find articles by what they are about, and new issues were hard to add ([spec](../spec.md) §1–§2). This
is the core of the new site: the archive and the info pages exist to lead here. The key decisions:
- Articles belong to `issues`, and search passages belong to `search`. Publishing writes both in one transaction, so readers never
  see half a variant ([ADR-0001](../adr/0001-own-articles-in-issues-and-passages-in-search-publish-in-one-transaction.md)).
- The preview is a database record tied to the Admin session. Corrections survive a reload. A stale tab cannot publish an older
  version ([ADR-0002](../adr/0002-keep-the-preview-as-a-database-record-tied-to-the-admin-session.md)).
- The .docx XML is read directly, and the split is proposed from paragraph styles. The sample file has no table of contents and no
  standard headings ([ADR-0003](../adr/0003-read-the-docx-xml-directly-and-propose-the-split-from-paragraph-styles.md)).
- Search compares the question with paragraph passages by vector similarity. The best passage becomes the excerpt
  ([ADR-0004](../adr/0004-search-paragraph-passages-by-vector-similarity-and-show-the-best-one-as-the-excerpt.md)).
- Each search costs money, so searches are limited: an in-memory one-minute window per address, plus a monthly count in the database
  ([ADR-0005](../adr/0005-limit-searches-with-an-in-memory-minute-window-and-a-database-monthly-count.md)).
- Every published address is kept in a register that outlives its article. An address never moves to another article, and a removed
  article's address stays «page not found»
  ([ADR-0006](../adr/0006-keep-every-published-article-address-in-a-register-that-outlives-its-article.md)).

This feature also completes cover-archive AC-09 on article pages (the language switch leads to the other language's Archive) and
AC-10 (publishing reaches the archive).

**How to use:**
- **Reader:** `/search?q=…` on the Ukrainian site, `/ru/search?q=…` on the Russian site. Article pages are at
  `/archive/<issue key>/<slug>` (Ukrainian) and `/ru/archive/<issue key>/<slug>` (Russian), for example
  `/ru/archive/2026-11/prostye-sredstva`.
- **Admin:** in «Номери» (`/admin/issues`), choose «Завантажити статті» on a variant. Upload the .docx through
  `POST /admin/api/variants/{variantId}/articles` (`uploadVariantFile` in [openapi.yaml](../contracts/openapi.yaml)).
  - On success: `200` with `article_count` and, for a published variant, `replaces`.
  - A refusal: `400 validation_error` with `details.file.reason`: `legacy_format` (with `format`: `doc`, `rtf` or `odt`), `not_docx`
    or `unreadable`. Nothing changes.
  - Then correct and tag the articles at `/admin/issues/<key>/<lang>/articles` and publish from «Опублікувати».

**Operational notes:**
- **Migrations:** four new migrations, applied on deploy with `npm run db:migrate` after `0002_create_issue`:
  - `drizzle/0003_create_article.sql` — articles, tags and the address register;
  - `drizzle/0004_create_passage.sql` — search passages with pgvector embeddings, and the monthly search count;
  - `drizzle/0005_create_variant_preview.sql` — Admin previews.

  `0004` stores pgvector columns. The extension itself is created by `0000_init`, so the managed Postgres must allow pgvector.
  Each migration reverts with `npm run db:down`, one per call, using its `drizzle/down/*.down.sql`.
- **Config:** `EMBEDDINGS_API_KEY` (required since the skeleton) is now used by every search and every publish. When the
  provider is down, search shows «search unavailable» and publishing refuses; nothing half-published remains. New optional variables (all in
  `.env.example`):
  - `SEARCH_MONTHLY_LIMIT` (default 50000);
  - `SEARCH_MIN_SIMILARITY` (default 0.35, **provisional** — tune it on the owner's 20 test questions, spec §8);
  - `SUBSCRIPTION_URL` (empty → the site's Subscription page);
  - `ORDER_PHONE` (empty → no phone offer).
- **Reverse proxy:** the per-address limit reads the client address from `X-Real-IP`. The proxy must set it. Without it, all
  Readers share one address, so 20 searches a minute would be the limit for the whole site.
- **Hostname:** in the verification run, the standalone server with `HOSTNAME=127.0.0.1` sent every Ukrainian (unprefixed) page into
  a 307 loop to itself. The locale rewrite targets `localhost`, and the server treated it as an external address. With
  `HOSTNAME=localhost` the pages answered `200`. Check `HOSTNAME` / the proxy's `Host` at the deploy step (roadmap step 6).
- **Windows build only:** as with issue-create, the standalone build does not copy sharp's libvips DLLs. Copy them by hand to run
  locally. The Linux build is checked at deploy.
- **Rollback:** revert the deploy, then run `npm run db:down` three times (0005 → 0004 → 0003). This drops the articles, passages and
  previews. Issues and Covers stay.

**Acceptance criteria delivered:** AC-01 to AC-20, including AC-03b, AC-13b and AC-15b:
- search with excerpts, the cover and Subscribe;
- refusals for an invalid question, search unavailable and too many searches;
- an honest «nothing found», and the UA→RU fallback;
- public article pages in one language, with «More from this issue» and «Similar articles»;
- upload, preview, correction and refusals;
- every article tagged;
- all-or-nothing publish;
- replacement with matching;
- addresses that never move;
- Admin-only actions;
- prefilled search-engine fields within their limits.

Every AC is covered by tests; the review gate passed ([review r2](../_review/review-2026-12-05-r2.md)).

**Verified on 2026-12-05** against the production build (`npm run build` + the standalone server), with Postgres served by PGlite +
pgvector. The run used the real sample file `11 rus 2026.docx`. The embeddings API was replaced by a local bag-of-words stand-in
(no API key here), so the wiring is real but the quality of the matches is not:
- AC-10: uploaded the real Russian variant → `200`, a preview of 79 articles in paper order in 109 ms. 15 articles were already
  tagged from rubric labels; the block that is not an article was flagged «Схоже, не стаття».
- AC-12: an RTF file → `400`, `legacy_format` / `rtf`. A non-docx → `400`, `not_docx`.
- AC-16: upload without a session → `401`. Before publishing, the preview's articles did not appear in search.
- AC-11: excluded the flagged block → «78 статей · 1 виключено».
- AC-13 / AC-13b: publishing was blocked while articles were untagged. Tagging «Здоровье» and «ЗДОРОВЬЕ » gave one tag.
- AC-19: the article page's search-engine title «… — ЗОЖ» and description were prefilled.
- AC-14: published → 78 articles in 340 ms. The list said «Опубліковано 78 статей».
- AC-01: a Russian search returned cards with excerpt, «№11, 2026», the cover thumbnail and the `/ru/subscription` link.
- AC-05: the same search on the Ukrainian site showed «Українською нічого не знайдено. Ці статті — російською мовою.» with `/ru/…`
  cards.
- AC-06 / AC-09: an article page answered `200` with `lang="ru"`, the full text and «Ещё из этого номера».
- AC-07: an unknown article address → `404`.
- AC-02: the question «!!!» → «Вопрос должен содержать от 1 до 200 символов текста».
- AC-03b: the 21st search in a minute from one `X-Real-IP` was refused; another address still searched.
- AC-15: re-uploading the published variant → `replaces: 78` and «Публікація замінить 78 опублікованих статей». Matched articles
  kept their tags, and the published article stayed public meanwhile.

Covered by tests only in this run:
- AC-03 (search unavailable);
- AC-04 («nothing found»: with stand-in vectors the similarity bar is not meaningful);
- AC-08 («Similar articles» needs a second issue);
- AC-15b, AC-17, AC-18, AC-20.
