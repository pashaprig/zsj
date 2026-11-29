---
status: draft            # draft | approved
feature_size: "M"
updated_at: "2026-11-29"
---

# UX flows — issue-create

> User flows for every UI-touching §4 user story, produced by `ux-flows` (after `clarify`, before
> `design`) and read by `design` (evidence for the target-surface + UI-architecture decisions),
> `sequences` (UI-driven flows align on SCR ids), `screens` (details every inventory row) and
> `plan-tests` (the e2e-through-UI paths). **Always markdown + mermaid `flowchart`**, whatever the
> design tool — this artifact is flow-altitude, not visual design.

## Platform decisions

- **Posture:** mobile-first, every layout designed for a 375 px phone width — the owner's decision of 2026-11-29 for **all** layouts of the site, the Admin area included. `docs/design-system.md` does not exist yet (the owner builds the design canon last, for all features together); the canon carries this as the project posture. It differs from earlier artifacts: [admin-login ux-flows](../admin-login/ux-flows.md) chose desktop-first with the sign-in page usable at 360 px, and [cover-archive ux-flows](../cover-archive/ux-flows.md) chose mobile-first at 360 px (its spec §6) — the canon reconciles them to this decision.
- **The Admin area is Ukrainian-only and outside both public language versions** (CONTEXT «Admin area»): no language switch on any Admin screen of this feature; every one carries the signed-in mark with «Вийти» (admin-login AC-01, AC-10).
- **The list of Issues is the hub.** Every action of this feature starts from a row of the list and returns to the list, at the Issue it changed, so the Admin sees the result in place.
- **Creating an Issue is one form, not a wizard:** year, number (one number, or two consecutive numbers for a double issue), the chosen languages and a Cover per chosen language, sent at once (US-01, AC-02). Adding the other variant later is a separate, smaller form for one language of an existing Issue (US-02).
- **Every delete passes an explicit confirmation step** that says what goes — one variant with its Cover, or the whole Issue with its last variant (AC-09); cancelling changes nothing. *Design input:* whether the step is a dialog over the list or a page of its own is `screens`' and `design`'s call.
- **Chosen Cover pictures stay in the Admin's form, never on the site, until the Issue, variant or new Cover is saved** (AC-02, AC-03, AC-04, AC-13). *Design input:* keeping chosen files in the form across a refusal is not what a plain form send does (a browser empties file fields on a new page) — how the form keeps them is `design`'s decision.
- **No new public screen.** This feature only decides what the existing public screens of cover-archive and article-search show (US-06).

## Screen inventory

| ID | Screen | Purpose | Entry | Exit |
|---|---|---|---|---|
| SCR-01 | List of Issues | The Admin's hub: all Issues by year, newest year first and open, other years closed; within a year newest number first, a double issue at its higher number; per row «№11, 2026» and, per language, «no variant», or the Cover thumbnail with «no articles yet» or «published, 78 articles», each with its actions. With no Issues yet: «no Issues yet» and «create an Issue» | the start page SCR-07; the return after every action of this feature; «open it» after a duplicate refusal on SCR-02 | «create an Issue» → SCR-02; «add variant» → SCR-03; «replace Cover» → SCR-04; «delete variant» → SCR-05; «upload articles» / «replace articles» → SCR-06 |
| SCR-02 | Create Issue form | Year, number or double number, the chosen languages and a Cover per chosen language; shows the wrong field and its rule, the reason a Cover is rejected, or that the Issue already exists | «create an Issue» on SCR-01; signing in again on SCR-08 after the session expired while sending it (refilled, Covers chosen again) | created → SCR-01 at the new Issue; already exists → SCR-01 at the existing Issue; session expired → SCR-08; cancel → SCR-01; every other refusal stays on SCR-02 |
| SCR-03 | Add variant form | One missing language of an existing Issue and its Cover; shows the reason a Cover is rejected, or that the language already has a variant | «add variant» on a «no variant» language of SCR-01; signing in again on SCR-08 | added → SCR-01 at the Issue; the language already has a variant → SCR-04 for it; session expired → SCR-08; cancel → SCR-01 |
| SCR-04 | Replace Cover form | One variant's current Cover and a new picture in its place, for a published variant too; shows the reason a new picture is rejected while the current Cover stays | «replace Cover» on SCR-01; the offer on SCR-03 when the language already has a variant; signing in again on SCR-08 | replaced or cancelled → SCR-01 at the Issue; session expired → SCR-08 |
| SCR-05 | Delete confirmation | Says what will be deleted — only this variant and its Cover, or the whole Issue together with its last variant — and asks to confirm | «delete variant» on SCR-01 (offered only for a variant with no published articles) | confirmed or cancelled → SCR-01; session expired → SCR-08 |
| SCR-06 | Article upload and preview | Uploading or replacing a variant's articles, their preview and publishing (owned by article-search, its AC-10, AC-14, AC-15); in this feature a destination from SCR-01 and the place where a preview of a deleted variant is refused (AC-10b) | «upload articles» or «replace articles» on SCR-01; a preview left open in another tab | back to SCR-01 (owned by article-search) |
| SCR-07 | Admin area start page | Where the Admin lands after signing in (owned by admin-login, its SCR-02); in this feature the way into SCR-01 | signing in with nothing else asked for | «Issues» → SCR-01 |
| SCR-08 | Admin sign-in page | The one password field (owned by admin-login, its SCR-01); here the stop for a Visitor and for a form sent after the Admin session expired | any page of this feature opened without a valid Admin session; a form of this feature sent after the session expired | correct password → the page asked for, or the form sent, refilled without its chosen pictures |
| SCR-09 | Public pages showing a variant | The public Archive and Issue page (owned by cover-archive, its SCR-01, SCR-02), search results and the article page (owned by article-search) — in this feature only to show what Readers see of a variant | public navigation, search, a shared link or a search engine | anything public; an address of an unpublished variant → SCR-10 |
| SCR-10 | Public «page not found» | The site-wide not-found page in the site's language (owned by article-search, its AC-07; cover-archive SCR-03) | an address of an unpublished variant, its Issue page or its Cover picture | «archive» or «search» → SCR-09 |

## Flows

### Flow: US-01 — Create an Issue

```mermaid
flowchart TD
    L["SCR-01 List of Issues"] -->|"«create an Issue»"| F["SCR-02 Create Issue form — year, number or double number, languages, a Cover per chosen language"]
    F -->|"cancels"| L
    F -->|"sends"| S{"Is the Admin session still valid?"}
    S -->|"no: it expired while sending"| SI["SCR-08 Sign-in page — session expired, nothing created, the pictures sent were not kept"]
    SI -->|"correct password"| FR["SCR-02 The same form — year, number and languages as entered, the Covers chosen again"]
    FR -->|"sends again"| S
    S -->|"yes"| V{"Do the fields and every chosen Cover pass their rules?"}
    V -->|"no: year outside 2002 to next year, number not 1 to 24 or two consecutive numbers, no language chosen"| FE["SCR-02 The wrong field and its rule — everything entered and every chosen Cover stay in the form"]
    V -->|"no: a Cover not JPEG, PNG or WebP by content, unreadable, over 10 MB, longer side under 600 or over 6000 px"| CE["SCR-02 The reason for each rejected Cover — the rest of the form and the good Covers stay"]
    FE -->|"corrects and sends"| S
    CE -->|"chooses another picture and sends"| S
    V -->|"yes"| D{"Is this year and number free — both numbers for a double issue?"}
    D -->|"no: the Issue exists, also after a double send or a resend after a slow answer"| DU["SCR-02 «This Issue already exists», naming the Issue that holds the number — nothing created, the chosen Covers used nowhere"]
    DU -->|"opens the existing Issue"| EX["SCR-01 List at the existing Issue — add its missing variant or replace a Cover there"]
    D -->|"yes"| OK["SCR-01 List at the new Issue — its variants with their Covers and «no articles yet», Readers see nothing of it"]
    OK -->|"«upload articles» for a variant"| UP["SCR-06 Article upload for that variant"]
```

From the list of Issues the Admin chooses «create an Issue» and gets one form: the year, the number (one number, or two consecutive numbers such as «7–8» for a double issue), one or both languages and a Cover picture for each chosen language. Cancelling returns to the list. If the Admin session expired while the form was being sent, nothing is created and no picture is kept; the sign-in page notes the expiry, and after the correct password the same form comes back with the year, number and languages filled in, and the Admin chooses the Cover pictures again. With a valid session the site checks the fields and the pictures together: a year outside 2002 to next year, a number that is not 1 to 24 or not two consecutive numbers, or no language chosen is shown at the wrong field with its rule; a Cover that is not a JPEG, PNG or WebP by its content, cannot be read, is over 10 MB, or has a longer side under 600 or over 6 000 pixels is shown with its reason. Both kinds of refusal can come at once, nothing is created, and everything the Admin entered and every picture that passed stays in the form. If the year and number are already taken — by the same Issue, by a double issue holding that number, or by the Admin's own double send or resend after a slow answer — nothing is created, the site names the Issue that holds the number and offers to open it; the list then shows that Issue, where the Admin adds its missing variant or replaces a Cover, choosing the picture again there. When everything passes, the list opens at the new Issue with each created variant's Cover and the state «no articles yet», and from that row the Admin goes straight to uploading a variant's articles. Readers see nothing of the new Issue (Flow US-06).

### Flow: US-02 — Add the other variant later

```mermaid
flowchart TD
    L["SCR-01 List — an Issue with «no variant» for one language"] -->|"«add variant»"| F["SCR-03 Add variant form — this Issue, this language, a Cover"]
    F -->|"cancels"| L
    F -->|"sends"| S{"Is the Admin session still valid?"}
    S -->|"no: it expired while sending"| SI["SCR-08 Sign-in page — nothing added, the picture sent was not kept"]
    SI -->|"correct password"| FR["SCR-03 The same form — the Cover chosen again"]
    FR -->|"sends again"| S
    S -->|"yes"| C{"Does the Cover pass the picture rules?"}
    C -->|"no"| CE["SCR-03 The reason the Cover is rejected — nothing added"]
    CE -->|"chooses another picture and sends"| S
    C -->|"yes"| U{"Does the Issue still have no variant in this language?"}
    U -->|"no: one was added meanwhile, e.g. in another tab"| DU["SCR-03 «An Issue has only one variant per language» — offers to replace that variant's Cover"]
    DU -->|"accepts the offer"| RC["SCR-04 Replace Cover form for that variant — Flow US-04"]
    U -->|"yes"| OK["SCR-01 List at the Issue — both variants, the other one's state unchanged, the new one «no articles yet»"]
    OK -->|"«upload articles» for the new variant"| UP["SCR-06 Article upload for that variant"]
```

An Issue with one variant shows the other language in the list as a neutral «no variant» with «add variant» — not as an error or unfinished work, because an Issue with one variant is complete (every issue before 2022 is Russian only), and the site lets any year have either language. The Admin chooses «add variant» and gets a small form for that Issue and that language, with a Cover picture to choose; cancelling returns to the list. An expired session behaves as in Flow US-01: nothing added, no picture kept, and after signing in the same form comes back with the picture to choose again. A picture that breaks the picture rules is refused with its reason and nothing is added. If, by the time the form is sent, the Issue already has a variant in that language — added meanwhile, for example in another tab — the site refuses, explains that an Issue has only one variant per language and offers to replace that variant's Cover instead, which leads to the replace-Cover form. Otherwise the list opens at the Issue with both variants: the earlier one keeps its state (published or not), and the new one is «no articles yet», ready for its articles.

### Flow: US-03 — See all Issues and their state

```mermaid
flowchart TD
    E(["Admin signed in"]) --> ST["SCR-07 Admin area start page"]
    ST -->|"«Issues»"| ANY{"Are there any Issues yet?"}
    ANY -->|"no"| EM["SCR-01 List — «no Issues yet» and «create an Issue»"]
    EM -->|"«create an Issue»"| CR["SCR-02 Create Issue form — Flow US-01"]
    ANY -->|"yes"| Y["SCR-01 List — years newest first, the newest year open with its Covers, every other year closed with its Covers not loaded"]
    Y -->|"opens a closed year — its Covers load now"| Y
    Y -->|"«create an Issue»"| CR
    Y -->|"a language with no variant"| NV["SCR-01 «no variant» — neutral, not an error"]
    NV -->|"«add variant»"| AV["SCR-03 Add variant form — Flow US-02"]
    Y -->|"a variant with no published articles"| UN["SCR-01 Cover thumbnail and «no articles yet» — also while a preview of its articles is open"]
    UN -->|"«upload articles»"| UP["SCR-06 Article upload and preview"]
    UN -->|"«replace Cover»"| RC["SCR-04 Replace Cover form — Flow US-04"]
    UN -->|"«delete variant»"| DL["SCR-05 Delete confirmation — Flow US-05"]
    Y -->|"a published variant"| PB["SCR-01 Cover thumbnail and «published, 78 articles» — no delete action"]
    PB -->|"«replace articles»"| UP
    PB -->|"«replace Cover»"| RC
    V(["Visitor opens the list or any form of this feature without an Admin session"]) --> SI["SCR-08 Sign-in page — no Admin data shown"]
    X(["Visitor sends create, add, replace or delete directly, by a script or from another site"]) --> NO["Refused with no screen — nothing changes, a picture sent is not kept anywhere"]
```

The signed-in Admin goes from the Admin area start page to the list of Issues. With no Issues yet it says so and offers «create an Issue». Otherwise the Issues are grouped by year, newest year first; only the newest year is open with its Covers, and every other year stays closed — its Covers are not loaded — until the Admin opens it. Within a year the Issues run from the newest number down, and a double issue sits where its higher number would. Each row shows «№11, 2026» and one state per language, each with its own actions: «no variant» with «add variant»; the Cover thumbnail with «no articles yet» and «upload articles», «replace Cover» and «delete variant»; or the Cover thumbnail with «published, 78 articles» and «replace articles» and «replace Cover», never delete. An open preview of a variant's articles does not move it out of «no articles yet». «Create an Issue» is always at hand. A Visitor — anyone without a valid Admin session — who opens the list or a form of this feature gets the sign-in page and sees no Admin data; a create, add, replace or delete action sent directly, by a script or from another site's page, is refused without any screen, changes nothing and keeps no picture it carried.

### Flow: US-04 — Replace a Cover

```mermaid
flowchart TD
    L["SCR-01 List — a variant's Cover thumbnail, published or not"] -->|"«replace Cover»"| F["SCR-04 Replace Cover form — the current Cover and a new picture"]
    F -->|"cancels"| L
    F -->|"sends"| S{"Is the Admin session still valid?"}
    S -->|"no: it expired while sending"| SI["SCR-08 Sign-in page — nothing changed, the picture sent was not kept"]
    SI -->|"correct password"| FR["SCR-04 The same form — the new picture chosen again"]
    FR -->|"sends again"| S
    S -->|"yes"| C{"Does the new picture pass the picture rules?"}
    C -->|"no"| CE["SCR-04 The reason the picture is rejected — the current Cover stays"]
    CE -->|"chooses another picture and sends"| S
    C -->|"yes"| OK["SCR-01 List at the Issue — the new Cover thumbnail, the variant's state and articles unchanged"]
    OK --> P{"Is the variant published?"}
    P -->|"yes"| PUB(["Within 1 minute Readers see the new Cover everywhere, and the old Cover's address shows the new one — Flow US-06"])
    P -->|"no"| HID(["Readers still see nothing of the variant"])
```

On any variant in the list — published or not — the Admin chooses «replace Cover» and gets a form with the current Cover and a place for the new picture; cancelling returns to the list with nothing changed. An expired session behaves as in Flow US-01: nothing changes, no picture is kept, and after signing in the form comes back with the new picture to choose again. A new picture that breaks the picture rules is refused with its reason, and the current Cover stays. A good picture takes the old one's place: the list shows the new thumbnail, while the variant's state, its articles and their addresses stay as they were, and the old Cover is not kept. For a published variant Readers see the new Cover everywhere within a minute, and anyone opening the old Cover's address — from a link or preview already shared — gets the new one (Flow US-06); for an unpublished variant Readers still see nothing.

### Flow: US-05 — Delete a mistaken variant or Issue

```mermaid
flowchart TD
    L["SCR-01 List — a variant with «no articles yet»"] -->|"«delete variant»"| W{"Is it the Issue's last variant?"}
    W -->|"yes"| CL["SCR-05 Delete confirmation — warns that the Issue is deleted together with its last variant"]
    W -->|"no"| CV["SCR-05 Delete confirmation — only this variant and its Cover"]
    CL -->|"cancels"| SAME["SCR-01 List — nothing changed"]
    CV -->|"cancels"| SAME
    CL -->|"confirms"| SL{"Session valid, and none of its articles published or being published right now?"}
    CV -->|"confirms"| SV{"Session valid, and none of its articles published or being published right now?"}
    SL -->|"session expired"| SI["SCR-08 Sign-in page — nothing deleted"]
    SV -->|"session expired"| SI
    SI -->|"correct password"| L
    SL -->|"articles published or being published"| RF["SCR-01 List — refused: a variant with published articles cannot be deleted, Readers' links must keep working, nothing changed"]
    SV -->|"articles published or being published"| RF
    SL -->|"yes"| GONE["SCR-01 List — the Issue and its Cover are gone, its year and number free to create again, an unfinished preview discarded"]
    SV -->|"yes"| PART["SCR-01 List at the Issue — only that variant and its Cover are gone, the other variant unchanged"]
    PV(["A preview of the deleted variant's articles is still open, e.g. in another tab"]) --> PR["SCR-06 Article preview"]
    PR -->|"publishes"| PRF["SCR-06 Refused — the variant no longer exists, no article becomes public, even if the same year and number were created again"]
```

The list offers «delete variant» only on a variant with no published articles; there is no separate «delete Issue» action — an Issue goes when its last variant goes. The Admin chooses «delete variant» and gets a confirmation that says what will go: for the Issue's last variant it warns that the whole Issue is deleted with it; otherwise only that variant and its Cover. Cancelling leaves everything as it was. On confirming, the site checks again: if the session expired, nothing is deleted and after signing in the Admin is back at the list; if the variant's articles were published meanwhile, or are being published at this moment, the site refuses, explains that a variant with published articles cannot be deleted because Readers' links to its articles must keep working, and nothing changes. Otherwise the deletion happens. For the last variant, the Issue and its Cover are gone, its year and number can be created again, and an unfinished preview of its articles is discarded. For a variant whose Issue keeps another one — including a published one — only that variant and its Cover go, and the other variant stays unchanged. If a preview of a deleted variant's articles is still open, for example in another tab, publishing it is refused with a note that the variant no longer exists, and no article becomes public — even if an Issue with the same year and number has been created again since.

### Flow: US-06 — See only finished variants

```mermaid
flowchart TD
    R(["Reader on the public site, in Ukrainian or Russian"]) --> A["SCR-09 Archive and search — only Published variants of this language and their articles"]
    R -->|"opens an address of an Issue, a variant or its Cover picture"| P{"Is that variant published?"}
    P -->|"no: none of its articles published yet"| NF["SCR-10 Public «page not found» — the same as for an Issue that never existed"]
    P -->|"yes"| IP["SCR-09 Issue page, article page or Cover — Cover, number and articles together"]
    NF -->|"«archive» or «search»"| A
    PUB(["Admin publishes the variant's articles"]) --> APP["SCR-09 Its Cover tile, number and articles appear together in this language's archive and search — nothing about the other language"]
    RC(["Admin replaces a published variant's Cover"]) --> NEW["SCR-09 Within 1 minute the new Cover everywhere — an old Cover address shows the new Cover"]
```

A Reader browsing the archive or searching, in either language, sees only Published variants of that language and their articles; an Issue or variant without published articles leaves no tile, no Cover and no search result. Opening an address that would belong to an unpublished variant — its Issue page, an article, or its Cover picture — gives the ordinary «page not found», exactly as for an Issue that never existed, with the way to the archive and search. The moment the Admin publishes a variant's articles, its Cover, number and articles appear together in that language's archive and search, and nothing on those pages tells the Reader whether the other language has a variant. When the Admin replaces a published variant's Cover, Readers see the new one everywhere within a minute, and an old Cover address already shared shows the new Cover.

## AC coverage

| AC | Shown by | Notes |
|---|---|---|
| AC-01 | Flow US-01 → «yes» → SCR-01 at the new Issue with «no articles yet» → «upload articles» → SCR-06 | Readers see nothing: Flow US-06 → «no» → SCR-10 |
| AC-02 | Flow US-01 → «no: year … no language chosen» → SCR-02 wrong field and its rule, everything kept | The «№11, 2026» label lives in SCR-01's row (Flow US-03) |
| AC-03 | Flow US-01 → «no: a Cover …» → SCR-02; Flow US-02 → «no» → SCR-03; Flow US-04 → «no» → SCR-04, the current Cover stays | The picture rules are named on the Flow US-01 edge |
| AC-04 | Flow US-01 → «no: the Issue exists …» → SCR-02 «already exists» → SCR-01 at the existing Issue | Double send, resend and the double-issue overlap are on the edge label and in the prose |
| AC-05 | Flow US-02 → «yes» → SCR-01 with both variants; Flow US-03 → «no variant», neutral | The public side of single-language Issues: Flow US-06 → «nothing about the other language» |
| AC-06 | Flow US-02 → «no: one was added meanwhile» → SCR-03 one variant per language → SCR-04 | The list never offers «add variant» for a language that has one, so the refusal comes only from a stale form |
| AC-07 | Flow US-03 → SCR-01 years, the three per-language states and their actions, opening a closed year | |
| AC-08 | Flow US-04 → «yes» → SCR-01 new thumbnail → published → new Cover within 1 minute; Flow US-06 → replaced Cover | |
| AC-09 | Flow US-05 → last variant → SCR-05 warning → confirm → Issue gone; cancel → nothing changed; not last → only that variant gone | |
| AC-10 | Flow US-05 → confirm → «articles published or being published» → refused; Flow US-03 → published variant has no delete action | No «delete Issue» action exists, so «the whole Issue» is reached only through its last variant |
| AC-10b | Flow US-05 → open preview of a deleted variant → SCR-06 publishing refused | |
| AC-11 | Flow US-06 → «no» → SCR-10; archive and search show only Published variants; publishing reveals nothing about the other language | |
| AC-12 | Flow US-03 → Visitor opens a page → SCR-08; Visitor sends an action directly → refused with no screen | Applies to every action of Flows US-01, US-02, US-04, US-05 |
| AC-13 | Flow US-01 → «no: it expired while sending» → SCR-08 → SCR-02 refilled, Covers chosen again | Flows US-02, US-04 and US-05 show the same rule (admin-login AC-09) |
