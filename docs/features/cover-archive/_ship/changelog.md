# Changelog — cover-archive

## cover-archive — browse the paper's covers by language and year, and open an issue's list of articles

**What:** Readers can now browse the newspaper's covers. The Ukrainian site shows only Ukrainian issues, and the Russian site
(`/ru`) shows only Russian ones.
- The archive opens at the newest year that has a published issue in the site's language. It shows that year's covers, newest
  first. A double issue reads «№7–8, 2026» and sorts by its higher number. A year switcher lists only the years that have
  something to show.
- Each cover opens its Issue page: the full cover, «№11, 2026», the number of articles and their titles in the paper's order.
  Each title opens its article page. The page also links to the previous and next issue in the same language (across years), back
  to the archive at that year, and to the Subscribe call.
- Before anything is published, the archive says that issues will appear here soon.
- Readers see nothing of an unpublished variant: no tile, no cover, no year, no «next issue» link. Its addresses give the same
  «page not found» as an issue that never existed. A page never shows whether an issue exists in the other language.
- The language switch leads to the other language's archive at the same year when it has issues there, otherwise at its newest
  year. It never leads to the same issue in the other language.
- Issue pages have readable addresses (`2026-11`, `2026-07-08`). A shared link previews with the cover and «№11, 2026». Search
  engines can index the year pages and Issue pages.

**Why:** Readers had no way to see which issues exist and what is in each one ([spec](../spec.md) §1–§2). Search result cards
(article-search) and the future home page reuse the archive's issue tile. The key decisions:
- Archive pages are rendered on every request, with no page cache. A newly published issue appears at once
  ([ADR-0001](../adr/0001-render-archive-pages-per-request-without-page-cache.md)).
- Public covers are served by the app at `/covers/<lang>/<key>/<size>` and checked for publication on every request, with a
  60-second browser cache and an ETag. A replaced cover shows within a minute
  ([ADR-0002](../adr/0002-serve-public-covers-through-an-app-route-with-60-second-cache.md)).
- The language switch passes only a year hint (`?year=2026`) to the other language's archive. It never names an issue, so it cannot
  reveal whether the issue has a variant there
  ([ADR-0003](../adr/0003-switch-language-through-a-year-hint-on-the-archive.md)).

**How to use:**
- Archive: `/archive` (Ukrainian) and `/ru/archive` (Russian) open at the newest year; `/archive/2025` is a year page.
- Issue page: `/archive/<year>-<number>`, for example `/ru/archive/2026-11` or `/ru/archive/2026-07-08` for a double issue.
- Cover picture: `/covers/<lang>/<key>/full` or `/thumb`, for example `/covers/ru/2026-11/thumb`.
- An issue appears once the Admin publishes its articles (article-search, «Опублікувати»).

**Operational notes:**
- **Migration:** none. cover-archive only reads tables created by issue-create and article-search.
- **Config:** a new **required** variable `SITE_URL`: the site's public origin, with no trailing slash (for example
  `https://zsj.example`). Link previews and the alternate-language hints use it. Set it before deploying this version. Without it,
  `getEnv()` rejects the whole configuration, so every page that reads the configuration fails, not only the archive. It is in
  `.env.example`.
- **Rollback:** revert the deploy. There is no data to undo. `SITE_URL` can stay set.

**Acceptance criteria delivered:** AC-01 through AC-11: the archive per language and year, the empty archive, the Issue page with
previous / next, «page not found» for empty years and wrong addresses, unpublished variants kept hidden, one language per page,
the language switch through the archive, readable addresses with link previews. AC-09 on article pages and AC-10 (publishing reaches
the archive) were already closed by article-search.

**Verified on 2026-12-06** against the production build (`npm run build` + the standalone server, `HOSTNAME=localhost`), with
Postgres served by PGlite + pgvector and the test data mix (`seedVisibilityMix`) plus WebP cover files:
- AC-01 / AC-02: `/ru/archive` → `200`: tiles №13, №11, №10, №9, №7–8 of 2026, newest first. The year switcher holds 2026, 2025
  and 2021. 2024, which has only an unpublished Ukrainian variant, is not listed. `/ru/archive/2025` → `200`.
- AC-03: `/archive/2024`, `/archive/2021`, `/ru/archive/2024` → `404`.
- AC-05: `/ru/archive/2026-11` → `200`: three article titles in order, each linking to its article page. «Previous» goes to
  `2026-10` and «next» to `2026-13`, skipping the unpublished №12. «Back» goes to `/ru/archive/2026`, and there is a Subscribe link.
- AC-06: `2026-07` (half of a double issue), `abc`, `<script>` → `404`. `2026-07-08` → `200`.
- AC-07: `/ru/archive/2026-12` and `/covers/ru/2026-12/full` → `404`. A published cover → `200`, `image/webp`,
  `Cache-Control: public, max-age=60`, with an ETag.
- AC-08: the Ukrainian archive shows only №13 of 2026. `/archive/2026-11` (Russian only) and `/covers/uk/2026-11/thumb` → `404`.
- AC-09: the switch on the Russian Issue page points to `/uk/archive?year=2026` → `/archive/2026`. `/archive?year=2025` (no
  Ukrainian issue that year) → `/archive/2026`. `/ru/archive?year=2024` → `/ru/archive/2026`.
- AC-10: setting `published_at` on the Ukrainian variant of №11 made `/archive/2026-11`, its tile and its cover answer `200` on the
  next request, with no restart.
- AC-11: the Issue page carries `og:title` «Здоровый образ жизни — №11, 2026» and an absolute `og:image` of its cover. No
  alternate-language `Link` header and no alternate link point from one variant to the other.

Not exercised by hand here: AC-04 (empty archive) and the year pages' alternate-language hints. Both are covered by the test suite.
As before, the Windows standalone build needs sharp's libvips DLLs copied by hand. The Linux build is checked at deploy (roadmap
step 6).
