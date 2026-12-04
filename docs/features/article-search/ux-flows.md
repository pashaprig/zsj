---
status: draft            # draft | approved
feature_size: "L"
updated_at: "2026-12-04"
---

# UX flows — article-search

> User flows for every UI-touching §4 user story, produced by `ux-flows` (after `clarify`, before
> `design`) and read by `design` (evidence for the target-surface + UI-architecture decisions),
> `sequences` (UI-driven flows align on SCR ids), `screens` (details every inventory row) and
> `plan-tests` (the e2e-through-UI paths). **Always markdown + mermaid `flowchart`**, whatever the
> design tool — this artifact is flow-altitude, not visual design.

## Platform decisions

- **Posture:** mobile-first, every layout designed for a 375 px phone width — the owner's decision of 2026-11-29 for **all** layouts of the site, the Admin area included (as in [issue-create ux-flows](../issue-create/ux-flows.md)). `docs/design-system.md` does not exist yet — the owner builds the design canon last, for all features together; the canon carries this posture.
- **Search is one page whose address carries the question** (spec AC-01 query rule): results, «nothing found», the Russian fallback and every refusal (bad question, too many searches, search unavailable) are states of that same page, with the question kept in its field — never a separate error page. Going back to, or sharing, that address shows the results again. Search result pages ask search engines not to list them (AC-18).
- **Search is reached from the site navigation** on the public pages and from the «page not found» page. *Design input:* a query field in the site header or a link to the search page — `design` / `screens` decide.
- **A search result opens a full article page, not a dialog** — the article needs its own stable address to be shared and listed by search engines (US-09).
- **One language per page.** The only place a page lists articles of the other language is the Russian fallback on the Ukrainian search page (AC-05), under its notice; opening one of those articles moves the Reader to the Russian version of the site with its Russian interface.
- **The language switch on an article page leads to the other language's archive** (cover-archive Flow US-06, spec §1 decision), never to a counterpart article.
- **The article page offers to order the whole issue by phone, next to the Subscribe call** — owner decision 2026-12-04, during this run: the article page's call to action is «order the whole newspaper by phone» plus the offer to subscribe, not a link to read on in the Issue page. The issue number is shown, not a way to the Issue page. Patched into spec AC-06 and §1 in the same run; the phone number itself is spec §8 OQ (set without a code change, like the subscription address) — where it is kept is `design`'s call.
- **«Show all» in «More from this issue» expands the list in place** — no new page.
- **This feature owns the site-wide public «page not found» page** (AC-07); cover-archive and issue-create point to it.
- **The Admin area is Ukrainian-only, outside the public language versions** — no language switch on any Admin screen (CONTEXT «Admin area»). The **List of Issues** (issue-create SCR-01) is the hub: «upload articles» and «replace articles» start there, and a published variant returns there with the count of published articles.
- **The preview is a list plus one article at a time.** The list (paper order) carries the whole-variant actions — join to the previous article, exclude a fragment, publish; opening an article gives its title, full text, split at a paragraph, tags, search-engine title and description, and in a re-upload its earlier version. Corrections apply to the preview at once; there is no separate «save». At 375 px one long form for ~80 articles would not be workable.
- **The preview lives only for the Admin session** (AC-10): sign-out or an ended session loses it; the Admin then uploads the file again. «Upload articles» on a variant that already has a preview in this session reopens that preview; uploading another file from it replaces it. *Design input:* where the preview is kept between requests is `design`'s decision.
- **Reading the file takes up to 30 s** (spec §6). *Design input:* the Admin needs to see that the file is being read rather than a page that seems stuck — how is `design`'s and `screens`' call.
- **Every publish passes a confirmation step** that says how many articles become public — not only a replacement (AC-15 demands it there): published articles cannot be unpublished (spec §3), so a first publish deserves the same stop. *Design input:* a dialog over the preview or a page of its own.

## Screen inventory

| ID | Screen | Purpose | Entry | Exit |
|---|---|---|---|---|
| SCR-01 | Search page | The query field and, by state: up to 10 result cards (title, best-matching Excerpt, the variant's cover, issue number and year) with one Subscribe call; the Russian fallback under its notice; «nothing found» with the archive and the Subscribe call; «the question must contain 1 to 200 characters of text»; «too many searches — try again in a minute»; «search is temporarily unavailable» with the archive. The question stays in the field in every state | the site navigation; «search» on SCR-03; a results address from the browser history, a bookmark or a shared link | a card → SCR-02 (a Russian-fallback card → SCR-02 on the Russian version); the archive → SCR-04; the Subscribe call → SCR-05; another question → SCR-01 |
| SCR-02 | Article page | One published article: title, full text with paragraphs and sub-headings, the variant's cover, issue number and year, at the end of the text the offer to order the whole issue by phone and the Subscribe call, «More from this issue» (10 following articles, «show all» expands in place) and «Similar articles» (up to 5); a list with nothing to show is left out | a card on SCR-01; a title on SCR-06; a link in «More from this issue» or «Similar articles» on another SCR-02; a shared link, a bookmark or a search engine; a renamed article's old address | another article → SCR-02; the language switch → SCR-04 of the other language; the Subscribe call → SCR-05; the phone-order call → a phone call, leaves the site |
| SCR-03 | Public «page not found» | The site-wide not-found page in the site's language, offering search and the archive (also used by cover-archive SCR-03 and issue-create SCR-10) | an article address that never existed or whose article was removed by a re-upload; any other public address with nothing behind it | «search» → SCR-01; «archive» → SCR-04 |
| SCR-04 | Archive | The archive year page of a language (owned by cover-archive, its SCR-01); here a destination only | the archive link on SCR-01 «nothing found» or «unavailable»; «archive» on SCR-03; the language switch on SCR-02 | leaves this feature |
| SCR-05 | Subscription destination | Where the Subscribe call leads: Ukrposhta's subscription page for the paper once the owner sets its address, until then the site's «Subscription» info page (spec §8; cover-archive SCR-05) | the Subscribe call on SCR-01 or SCR-02 | leaves this feature |
| SCR-06 | Issue page | One Published variant with all its article titles (owned by cover-archive, its SCR-02); here only a way into SCR-02 | an Issue page opened in the archive | an article title → SCR-02 |
| SCR-07 | List of Issues | The Admin's hub (owned by issue-create, its SCR-01): per variant «no articles yet» with «upload articles», or «published, 78 articles» with «replace articles»; after a publish it shows how many articles were published | the Admin area; the return after publishing or replacing; «go to the list» on SCR-08 or SCR-09 | «upload articles» / «replace articles» → SCR-08, or SCR-09 when this session already has a preview of the variant |
| SCR-08 | Upload page | One variant (e.g. Issue №11, 2026, Russian) and a Word file to choose; for a published variant the warning that publishing will replace its published articles. Shows the reason a file is refused, or that the Issue and its variant must be created first | «upload articles» / «replace articles» on SCR-07; a direct address or an old tab; «upload another file» on SCR-09; signing in again on SCR-12 | a file read → SCR-09; no Issue or variant → SCR-07; cancel → SCR-07; session expired → SCR-12 |
| SCR-09 | Preview | The articles the site found, in paper order, each with title, beginning of text and length, and its tags; join to the previous article, exclude a fragment, publish. In a re-upload: the match to each earlier version, changed texts and changed titles marked, the old articles to be removed. Shows why publishing is blocked or failed. Nothing of it is visible to Readers | a file read on SCR-08; «upload articles» on SCR-07 with a preview open; back from SCR-10; cancel on SCR-11 | an article → SCR-10; «upload another file» → SCR-08; publish → SCR-11; the variant gone → SCR-07; session expired → SCR-12 |
| SCR-10 | Preview article | One article of the preview: title and full text to edit, split at a paragraph, tags with suggestions, the search-engine title and description; in a re-upload its earlier version and the match to correct | an article on SCR-09, including one named in a «publishing blocked» message | back → SCR-09 |
| SCR-11 | Publish confirmation | Says how many articles become public and that this cannot be undone; for a re-upload how many published articles are replaced, how many removed and how many addresses change | publish on SCR-09 once every check passes | confirmed → SCR-07 (or SCR-09 on failure); cancelled → SCR-09; session expired → SCR-12 |
| SCR-12 | Admin sign-in page | The one password field (owned by admin-login, its SCR-01); here the stop for a Visitor and for an upload or publish sent after the Admin session ended | any screen of SCR-08 to SCR-11 opened or sent without a valid Admin session | correct password → SCR-08 of the variant (any preview is lost) |

## Flows

### Flow: US-01 — Search articles by meaning

```mermaid
flowchart TD
    NAV(["Reader opens search from the site navigation, or «search» on the not-found page"]) --> S["SCR-01 Search page — empty field, on the Ukrainian or the Russian version"]
    LINK(["Reader goes back to, bookmarks or opens a shared results address that carries the question"]) --> V
    S -->|"types a question and submits"| V{"Is the question 1 to 200 characters with some text?"}
    V -->|"no: empty, only spaces or punctuation, over 200 characters"| QE["SCR-01 «the question must contain 1 to 200 characters of text» — what was typed stays, no search"]
    QE -->|"corrects and submits"| V
    V -->|"yes"| R{"Has this address made 20 searches within the last minute?"}
    R -->|"yes"| TM["SCR-01 «too many searches — try again in a minute» — no search, the question stays"]
    R -->|"no"| U{"Is search available — the service answers and the monthly limit is not reached?"}
    U -->|"no"| UN["SCR-01 «search is temporarily unavailable» with the archive"]
    UN -->|"follows the archive"| AR["SCR-04 Archive — the rest of the site keeps working"]
    U -->|"yes"| M{"Any article close enough in the language of this site version?"}
    M -->|"yes"| RES["SCR-01 Results — up to 10 cards, closest first: title, best-matching Excerpt, the variant's cover, issue number and year, and one Subscribe call"]
    M -->|"no"| NONE[["No match in this language — Flow US-02 and Flow US-03"]]
    RES -->|"opens a card"| ART["SCR-02 Article page"]
    RES -->|"follows the Subscribe call"| SUB["SCR-05 Subscription destination"]
    RES -->|"asks another question"| V
```

The Reader opens search from the site navigation (or from the «page not found» page) on the Ukrainian or Russian version and types a question in their own words. A question that is empty, only spaces or punctuation, or longer than 200 characters is not searched: the page says it must contain 1 to 200 characters of text and keeps what was typed. A valid question is next checked against the per-address limit — the 20th search within a minute from the same address gets «too many searches — try again in a minute», without searching and without affecting other Readers. Then, if the paid search service fails or the monthly search limit is reached, the page says search is temporarily unavailable and offers the archive; the rest of the site works as usual. Otherwise the site searches in the language of the site version, whatever alphabet the question is typed in: when articles match closely enough, the Reader sees up to 10 cards, closest first, each with the title, the Excerpt that best matches the question, the variant's cover, the issue number and year, plus one Subscribe call on the page. A card opens the article page; the Subscribe call leads to the subscription destination; another question starts again. The question is part of the page's address, so going back or sharing it shows the same search again (and counts as a search). When nothing matches in this language, Flows US-02 and US-03 take over.

### Flow: US-02 — Know honestly when nothing matches

```mermaid
flowchart TD
    Q(["Reader submits a valid question within the limits, search available — Flow US-01"]) --> L{"Which version of the site?"}
    L -->|"Russian"| RU{"Any Russian-variant article close enough?"}
    RU -->|"yes"| RES["SCR-01 Results — Flow US-01"]
    RU -->|"no"| NF["SCR-01 «nothing found» — the archive and the Subscribe call, no loosely related articles, the question not repeated as the page title"]
    L -->|"Ukrainian"| UK{"Any Ukrainian-variant article close enough?"}
    UK -->|"yes"| RES
    UK -->|"no"| RUF{"Any Russian-variant article close enough?"}
    RUF -->|"yes"| FB["SCR-01 Russian results under a notice — Flow US-03"]
    RUF -->|"no"| NF
    NF -->|"follows the archive"| AR["SCR-04 Archive"]
    NF -->|"follows the Subscribe call"| SUB["SCR-05 Subscription destination"]
    NF -->|"asks another question"| Q
```

After a valid search, the site looks only for articles close enough to the question — weak matches are cut, never shown as filler. On the Russian version, no close Russian-variant article means «nothing found». On the Ukrainian version, «nothing found» comes only when neither a Ukrainian-variant nor a Russian-variant article is close enough (otherwise Flow US-03). The «nothing found» state offers the issue archive and the Subscribe call, shows no loosely related articles, and does not repeat the question as the page title (against search-spam pages). The Reader can follow the archive, the Subscribe call, or ask another question.

### Flow: US-03 — Get Russian articles when no Ukrainian ones match

```mermaid
flowchart TD
    Q(["Reader searches on the Ukrainian version, no Ukrainian-variant article is close enough — Flow US-02"]) --> FB["SCR-01 Notice «nothing found in Ukrainian, these articles are in Russian» above up to 10 Russian-variant cards, closest first, and the Subscribe call"]
    FB -->|"opens a card"| ART["SCR-02 The article at its one address on the Russian version, with the Russian site interface"]
    FB -->|"follows the Subscribe call"| SUB["SCR-05 Subscription destination"]
    RQ(["Reader searches on the Russian version, in any alphabet"]) --> RO["SCR-01 Only Russian-variant results — never Ukrainian ones, never a fallback"]
```

On the Ukrainian version, when no Ukrainian-variant article matches but Russian-variant articles do, the Reader sees those Russian articles — the same cards, up to 10, closest first — under a notice that nothing was found in Ukrainian and these articles are in Russian, with the Subscribe call. Opening one takes the Reader to that article's only address, on the Russian version of the site, so from there the site interface is Russian too. The fallback runs one way only: on the Russian version the Reader only ever gets Russian-variant articles, even for a question typed in Ukrainian letters.

### Flow: US-04 — Read the full article

```mermaid
flowchart TD
    ART["SCR-02 Article page — title, full text with paragraphs and sub-headings, the variant's cover, issue number and year, and at the end of the text the offer to order the whole issue by phone and the Subscribe call"]
    RES["SCR-01 Search results"] -->|"opens a card"| ART
    ISS["SCR-06 Issue page"] -->|"opens an article title"| ART
    EXT(["Reader opens an article address from a shared link, a bookmark or a search engine"]) --> EX{"Does the address belong to a published article?"}
    EX -->|"yes"| ART
    EX -->|"no: it never existed, or its article was removed by a re-upload"| NF["SCR-03 «Page not found» in the site's language"]
    NF -->|"«search»"| S["SCR-01 Search page"]
    NF -->|"«archive»"| AR["SCR-04 Archive"]
    ART -->|"switches the site language"| AR2["SCR-04 Archive of the other language — cover-archive Flow US-06"]
    ART -->|"follows the Subscribe call"| SUB["SCR-05 Subscription destination"]
    ART -->|"taps the phone number to order the whole issue"| TEL(["A phone call to the editorial office — leaves the site"])
    ART -->|"reads on below the text"| MORE[["Flow US-05"]]
```

The Reader opens an article from a search result card, from its Issue page, or from outside — a shared link, a bookmark, a search engine. The article page shows the title, the full text with its paragraphs and sub-headings, the cover of its Language variant, the issue number and year, and at the end of the text an offer to order the whole issue by phone together with the Subscribe call (owner decision of this run, see Platform decisions); tapping the phone number starts a call and leaves the site. The language switch leads to the other language's archive, never to a counterpart article. An article address that never existed, or whose article a re-upload removed, gives the site-wide «page not found» page in the site's language, offering search and the archive. Below the text the reading funnel continues (Flow US-05).

### Flow: US-05 — Keep reading the newspaper

```mermaid
flowchart TD
    ART["SCR-02 Article page — e.g. Russian variant of Issue №11, tagged «Бронхит»"] -->|"reaches the end of the text"| END["SCR-02 End of the article — the Subscribe call with the offer to order the issue by phone, «More from this issue», «Similar articles» — a list with nothing to show is left out, the article never lists itself, every listed article is of the same language"]
    END -->|"follows the Subscribe call"| SUB["SCR-05 Subscription destination"]
    END -->|"opens one of «More from this issue» — the 10 articles that follow this one in paper order, continuing from the variant's start"| A2["SCR-02 Another article of the same variant"]
    END -->|"«show all»"| ALL["SCR-02 «More from this issue» expanded in place — every other article of the variant in paper order"]
    ALL -->|"opens one"| A2
    END -->|"opens one of «Similar articles» — up to 5 articles of other issues in the same language sharing a tag, most shared tags first, then newer issues"| A3["SCR-02 An article of another issue in the same language"]
    A2 -->|"reads to its end"| END
    A3 -->|"reads to its end"| END
```

At the end of an article the Reader finds the Subscribe call and two lists. «More from this issue» lists the 10 articles that follow this one in the same Language variant, in the order of the paper, continuing from the variant's first article after its last; «show all» expands it in place to every other article of the variant. «Similar articles» lists up to 5 articles from other issues of the same language that share at least one tag with this one — those sharing the most tags first, and among equals the newer issues first. Every listed article is of the same Language variant language as the page (a Ukrainian article lists only Ukrainian-variant articles), an article never lists itself, and a list with nothing to show is not displayed. Any listed article opens its own page with the same end block, so the Reader can keep going; the Subscribe call leads to the subscription destination.

### Flow: US-06 — Upload a Language variant and check its split

```mermaid
flowchart TD
    L["SCR-07 List of Issues — a variant with «no articles yet»"] -->|"«upload articles»"| P0{"Does this Admin session already have a preview of this variant?"}
    P0 -->|"no"| UP["SCR-08 Upload page — Issue №11, 2026, Russian variant, a Word file to choose"]
    D(["Admin opens a variant's upload page directly — an old link or another tab"]) --> EXV{"Do the Issue and this variant with its cover exist?"}
    EXV -->|"no"| NOV["SCR-08 «create the Issue and its variant with a cover first» — no upload accepted"]
    NOV -->|"goes to the list"| L
    EXV -->|"yes"| UP
    UP -->|"cancels"| L
    UP -->|"chooses a file and sends"| S{"Is the Admin session still valid?"}
    S -->|"no"| SI["SCR-12 Sign-in page — nothing uploaded"]
    SI -->|"correct password"| UP
    S -->|"yes"| F{"A readable .docx of at most 10 MB, with article titles found?"}
    F -->|"no: not .docx — an older .doc, .rtf or .odt is asked to be re-saved as .docx — unreadable, over 10 MB, no article titles"| FE["SCR-08 The reason for the refusal — nothing changes in the variant"]
    FE -->|"chooses another file"| S
    F -->|"yes — the site reads the file, up to 30 s"| PV["SCR-09 Preview — found articles in paper order, each with title, beginning of text and length — nothing visible to Readers"]
    P0 -->|"yes"| PV
    PV -->|"joins an article to the previous one, or excludes a fragment that is not an article such as the cover teaser lines"| PV
    PV -->|"opens an article"| PA["SCR-10 Preview article — title and full text to edit, split at a paragraph"]
    PA -->|"edits the title or the text, e.g. drops a letter writer's street address, or splits at a paragraph, then goes back"| PV
    PV -->|"«upload another file» — it replaces this preview"| UP
    PV -->|"tags and publishes"| PUB[["Flow US-07"]]
    VIS(["Visitor without an Admin session opens an upload page or a preview"]) --> SI
    X(["Visitor sends an upload, a publish or a replace directly, by a script or from another site"]) --> NO["Refused with no screen — nothing changes"]
```

From the list of Issues the Admin chooses «upload articles» on a variant with no articles yet and gets the upload page for that variant (Issue №11, 2026, Russian) with a Word file to choose; if this session already holds a preview of the variant, the preview reopens instead. An upload page opened directly for an Issue or variant that does not exist (for example Issue №12 not created yet, or its Ukrainian variant missing) accepts no upload and tells the Admin to create the Issue and its variant with a cover first, leading back to the list. A file sent after the Admin session has ended uploads nothing and leads to the sign-in page, then back to the upload page. The site refuses a file that is not a .docx (an older .doc, .rtf or .odt is asked to be re-saved as .docx), cannot be read, is over 10 MB, or has no article titles the site can find — naming which reason applies, with nothing changed in the variant. A good file is read (up to 30 s) and the preview shows the articles found, in the order of the paper, each with its title, the beginning of its text and its length; Readers see nothing of it. In the list the Admin joins an article to the previous one or excludes a fragment that is not an article; opening an article lets them edit its title or text (for example drop a letter writer's street address) or split it at a paragraph. Every correction shows at once in the preview, and only the corrected list will be published. Uploading another file for the variant replaces the preview. A Visitor without an Admin session who opens an upload page or a preview gets the sign-in page; an upload, publish or replace sent directly is refused without a screen and changes nothing.

### Flow: US-07 — Tag the articles and publish the variant at once

```mermaid
flowchart TD
    PV["SCR-09 Preview — each article with its tags, a rubric label from the file such as «БРОНХИТ» already a tag"] -->|"opens an article"| PA["SCR-10 Preview article — its tags"]
    PA -->|"types a tag — same-language tags already used are suggested, letter case and extra spaces ignored, shown as first saved"| PA
    PA -->|"keeps, removes or replaces the rubric tag, goes back"| PV
    PV -->|"«publish»"| T{"Does every article have a tag, and every search-engine title and description fit its limits?"}
    T -->|"no: articles without a tag"| TE["SCR-09 Publishing blocked — names the articles that still need a tag, every article needs at least one"]
    T -->|"no: a title or description empty or too long — Flow US-10"| SE["SCR-09 Publishing blocked — names the article and the field"]
    TE -->|"opens a named article"| PA
    SE -->|"opens a named article"| PA
    T -->|"yes"| C["SCR-11 Publish confirmation — 78 articles become public, publishing cannot be undone"]
    C -->|"cancels"| PV
    C -->|"confirms"| S{"Is the Admin session still valid, and the variant still there?"}
    S -->|"session ended"| SI["SCR-12 Sign-in page — nothing published, the preview is lost"]
    SI -->|"correct password"| UP["SCR-08 Upload page of the variant — the file to upload again"]
    S -->|"the variant was deleted meanwhile, e.g. in another tab"| GONE["SCR-09 «this variant no longer exists» — nothing published"]
    GONE -->|"goes to the list"| L["SCR-07 List of Issues"]
    S -->|"yes"| P{"Did publishing complete?"}
    P -->|"no"| PF["SCR-09 «publishing failed» — no article public, the preview with its corrections and tags kept to retry"]
    PF -->|"«publish» again"| T
    P -->|"yes — all articles at once"| OK["SCR-07 List at the Issue — «78 articles published», the variant «published, 78 articles»"]
```

In the preview every article shows its tags; an article that carries a rubric label in the Word file (for example «БРОНХИТ») already has it as a tag, which counts without any action and can be removed or replaced. Opening an article, the Admin types tags: tags already used on articles of the same language are suggested, letter case and extra spaces are ignored («Бронхит», «БРОНХИТ» and « бронхит » are one tag, shown as first saved), and the issue number is never a tag. On «publish» the site checks that every article has a tag and that every search-engine title and description fits its limits; if not, publishing is blocked and the preview names the articles (and, for the limits, the fields) to fix, each one a step away. When everything passes, a confirmation says how many articles become public and that publishing cannot be undone; cancelling returns to the preview. If the Admin session ended meanwhile, nothing is published, the preview is lost and after signing in the Admin is back at the upload page; if the variant was deleted meanwhile (issue-create AC-10b), nothing is published and the Admin is told the variant no longer exists. If publishing fails, no article becomes public and the preview with its corrections and tags stays to retry. On success all the articles become readable, searchable and listed in «More from this issue» at the same moment, and the list of Issues opens at the Issue saying how many articles were published.

### Flow: US-08 — Replace a variant's articles after a fix

```mermaid
flowchart TD
    L["SCR-07 List of Issues — a variant «published, 78 articles»"] -->|"«replace articles»"| UP["SCR-08 Upload page — warns that publishing will replace the 78 published articles"]
    UP -->|"cancels"| L
    UP -->|"chooses a corrected file — the same checks as Flow US-06"| PV["SCR-09 Preview in replace mode — the same warning, each new article matched to its earlier version by title and place in the paper, changed texts marked, changed titles marked as a changed address, old articles with no match listed as to be removed"]
    PV -->|"opens a matched article"| PA["SCR-10 Preview article — its earlier version, kept tags and search-engine title and description, the new title and text"]
    PA -->|"corrects the match, or re-checks a changed text, e.g. that removed personal details have not come back"| PV
    PV -->|"«publish» — the checks of Flow US-07"| C["SCR-11 Replace confirmation — the 78 published articles replaced by the new ones, how many removed, how many addresses change"]
    C -->|"cancels"| PV
    C -->|"confirms"| R{"Did the replacement complete?"}
    R -->|"no"| PF["SCR-09 «publishing failed» — the 78 published articles stay as they were, the preview kept to retry"]
    R -->|"yes"| OK["SCR-07 List at the Issue — «published, N articles», no old article left in search"]
    OLD(["Reader opens a renamed article's old address"]) --> NEW["SCR-02 The article at its new address"]
    REM(["Reader opens a removed article's address"]) --> NF["SCR-03 «Page not found»"]
```

For a variant that is already published, the list offers «replace articles». The upload page and then the preview warn that publishing will replace the published articles (78 in the example); the file passes the same checks as a first upload. In the preview each new article is matched to its earlier version by title and place in the paper; a matched article keeps its tags and its search-engine title and description but takes its title and text from the new file. The preview marks every matched article whose text differs from the published one, and every one whose title — and so whose address — changes; old articles with no match are listed as to be removed. Opening an article shows its earlier version, so the Admin can correct the match and re-check a changed text (for example that personal details removed earlier have not come back). Publishing runs the same tag and limit checks as Flow US-07, then a confirmation states what is replaced and removed and how many addresses change; only after it does the replacement happen. If it fails, the published articles stay exactly as they were and the preview is kept. On success the list shows the new count and no article of the old upload remains in search. Afterwards a renamed article's old address always leads Readers to its new one, and a removed article's address gives «page not found».

### Flow: US-09 — Share and find articles from outside the site

```mermaid
flowchart TD
    ART["SCR-02 Article page — one public address on its variant's language version: the issue's year and two-digit number, then the title in Latin letters, e.g. «…/2026-11/bronhit»"] -->|"copies the address and shares it"| LINK(["The link in a messenger or a social network"])
    LINK --> PRV[["Link preview outside the site — the cover of the article's variant, its search-engine title and description"]]
    PRV -->|"someone opens the link"| ART2["SCR-02 The same article, for anyone"]
    SE(["A search engine lists the article page"]) -->|"Reader opens the result"| ART2
    RN(["Reader opens an address the article had before a re-upload renamed it"]) --> ART2
    DUP(["Two articles of one variant have the same title"]) --> TWO["SCR-02 Each at its own address — an address once published is never given to another article"]
    SPAM(["A search engine reaches a search results address, e.g. from a spam link"]) --> SR["SCR-01 Search page — asks search engines not to list it"]
    GONE(["Reader opens a removed article's address"]) --> NF["SCR-03 «Page not found»"]
```

Every published article has exactly one public address, on the version of the site in its variant's language: the issue's year and two-digit number(s) as in the archive («2026-11», «2026-07-08» for a double issue), then the title in Latin letters, lower case, joined by hyphens, cut at a whole word to at most 60 characters — never an internal number. The Reader copies and shares it; the messenger or social network shows the cover of the article's Language variant with the article's search-engine title and description, and whoever opens the link sees the same article. Search engines list article pages, so a Reader can arrive straight from a search result. Two articles with the same title get different addresses; an address that was ever published never moves to another article — a renamed article's old address keeps leading to it, and a removed article's address stays «page not found». Search result pages ask search engines not to list them, so junk queries linked from elsewhere don't become indexed pages.

### Flow: US-10 — Describe each article for search engines

```mermaid
flowchart TD
    PV["SCR-09 Preview"] -->|"opens an article"| PA["SCR-10 Preview article — search-engine title prefilled from the title and the paper's name, description from the first sentences, both already within the limits"]
    PA -->|"edits the search-engine title or description, goes back"| PV2["SCR-09 Preview with the edited values"]
    PV2 -->|"«publish» — Flow US-07"| CHK{"Every title 1 to 70 and every description 1 to 160 characters?"}
    CHK -->|"no"| BL["SCR-09 Publishing blocked — names each article and field that must be 1 to 70 or 1 to 160 characters"]
    BL -->|"opens a named article"| PA
    CHK -->|"yes, after the other checks and the confirmation"| OUT[["Published — search engines and link previews show these values, Flow US-09"]]
```

Every article in the preview already has a search-engine title, made from its title and the paper's name, and a description, made from its first sentences — both cut at a whole word to fit (the paper's name is dropped first from the title), so the site's own prefill never blocks publishing. Opening an article, the Admin can edit both. At «publish» a title that is empty or longer than 70 characters, or a description that is empty or longer than 160, blocks publishing, and the preview names each article and field to fix; each is one step away. Once published, these are what search engines and link previews show for the article page (Flow US-09).

## AC coverage

| AC | Shown by | Notes |
|---|---|---|
| AC-01 | Flow US-01 → «yes» of the last decision → SCR-01 Results (≤10 cards, Subscribe call) → SCR-02 / SCR-05 | Card content is `screens`' job |
| AC-02 | Flow US-01 → «no» of «1 to 200 characters» → SCR-01 message, text kept | |
| AC-03 | Flow US-01 → «no» of «search available» → SCR-01 «temporarily unavailable» → SCR-04 | The rest of the site keeps working (node label) |
| AC-03b | Flow US-01 → «yes» of «20 searches within the last minute» → SCR-01 «too many searches» | The query rule (address carries the question, recorded nowhere) is shown by the LINK entry of Flow US-01; «recorded nowhere» is not UI — N/A for flows, `design` / `plan-tests` own it |
| AC-04 | Flow US-02 → both «no» paths → SCR-01 «nothing found» → SCR-04 / SCR-05 | |
| AC-05 | Flow US-02 → Ukrainian «no» → Russian «yes» → Flow US-03 → SCR-01 notice + Russian cards → SCR-02 on the Russian version; Russian version → Russian-only | |
| AC-06 | Flow US-04 → SCR-01 / SCR-06 / outside → SCR-02 (title, full text, cover, issue, Subscribe call) | Includes the phone-order offer — added to AC-06 on 2026-12-04 (owner decision during this run) |
| AC-07 | Flow US-04 → «no» → SCR-03 → search / archive; Flow US-08 → removed address → SCR-03; Flow US-09 → removed address | |
| AC-08 | Flow US-05 → end block → «More from this issue» (10 following, wrapping, «show all» in place), «Similar articles» (≤5, ordering), empty lists left out | |
| AC-09 | Flow US-05 → END node label: same language only, never itself | Domain invariant shown as a property of the lists |
| AC-10 | Flow US-06 → good file → SCR-09 preview (paper order, title, beginning, length, invisible to Readers); P0 «yes» → reopen preview; «upload another file» replaces it; Flow US-07 → session ended → preview lost | |
| AC-11 | Flow US-06 → SCR-09 join / exclude; SCR-10 edit title or text, split at a paragraph | |
| AC-12 | Flow US-06 → «no» of the file check → SCR-08 reason, nothing changes | |
| AC-13 | Flow US-07 → «no: articles without a tag» → SCR-09 blocked, names them → SCR-10 | |
| AC-13b | Flow US-07 → SCR-09 rubric label as tag; SCR-10 suggestions, case-insensitive, first spelling kept | «never shown to Readers» — no Reader screen shows tags (Flows US-04, US-05) |
| AC-14 | Flow US-07 → confirm → «yes» → SCR-07 with the count; «no» → SCR-09 «publishing failed», preview kept | All-at-once visibility in the success node label |
| AC-15 | Flow US-08 → SCR-08 / SCR-09 warning, matching, marks, SCR-10 earlier version, SCR-11 confirmation, failure keeps old articles; renamed old address → SCR-02 | |
| AC-15b | Flow US-09 → DUP → own addresses, never reused; renamed address → same article; removed → SCR-03 | |
| AC-16 | Flow US-06 → Visitor → SCR-12; direct send → refused, no screen; «nothing visible to Readers» on SCR-09 | |
| AC-17 | Flow US-06 → «no» of «Issue and variant exist» → SCR-08 «create the Issue … first» → SCR-07 | |
| AC-18 | Flow US-09 → one address on the variant's language version, readable form; search engine → SCR-02; results page not listed; Flow US-03 → Russian article at its Russian address | |
| AC-19 | Flow US-10 → SCR-10 prefilled title and description, editable → shown by search engines and link previews; Flow US-09 → link preview with the variant's cover | The cover in link previews added to AC-19 on 2026-12-04 (owner decision during this run) |
| AC-20 | Flow US-10 → «no» of the limit check → SCR-09 blocked, names article and field → SCR-10 | |
