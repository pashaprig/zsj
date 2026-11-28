---
status: draft            # draft | approved
feature_size: "S"
updated_at: "2026-11-28"
---

# UX flows — admin-login

> User flows for every UI-touching §4 user story, produced by `ux-flows` (after `clarify`, before
> `design`) and read by `design` (evidence for the target-surface + UI-architecture decisions),
> `sequences` (UI-driven flows align on SCR ids), `screens` (details every inventory row) and
> `plan-tests` (the e2e-through-UI paths). **Always markdown + mermaid `flowchart`**, whatever the
> design tool — this artifact is flow-altitude, not visual design.

## Platform decisions

- **Posture:** desktop-first, and the sign-in page and «Вийти» work on a 360 px phone without sideways scrolling — a deviation from the public site's mobile-first posture (cover-archive): the Admin area is used by one person who uploads Word files and Cover pictures, which is computer work; the phone case is signing in or out from another device. `docs/design-system.md` does not exist yet (the owner builds the design canon last, for all features together); the canon must confirm this posture or record a deviation.
- **The Admin area is Ukrainian-only and outside both public language versions** (architecture map, CONTEXT «Admin area»): no language switch on any screen of this feature, and no public page links to it (AC-06).
- **The sign-in form is a full page, never a dialog over an Admin area page** — nothing of the requested page may load behind it (AC-04). *Design input:* whether a Visitor is sent to a separate sign-in address that carries the requested page, or the form is shown at the requested address itself, is `design`'s decision; the flows only require that the requested page is remembered and that the return target is always an Admin area page (AC-01).
- **One field, no username, no «forgot password» link** (spec §1, §3): recovery and rotation happen outside the site, in the server configuration.
- **Every Admin area page carries a «signed in» mark with «Вийти»** for a signed-in Admin (AC-01, AC-10), so signing out is one click from anywhere in the area.
- **Admin area actions have no screen of their own when called without a session.** A direct call — by a script or from another site's page — is refused without any page that explains it (AC-05, spec §6.1); only a person in a browser opening an Admin area page meets the sign-in page.

## Screen inventory

| ID | Screen | Purpose | Entry | Exit |
|---|---|---|---|---|
| SCR-01 | Sign-in page | The one password field. Shows, as the case may be: «Введіть пароль», «Неправильний пароль», a note that the session has expired, the minutes to wait during a pause, or that sign-in is temporarily unavailable | opening any Admin area address without a valid Admin session (existing page or not); «Вийти»; a session ended by expiry, sign-out elsewhere or a new stored password value | correct password → SCR-03 (the remembered page) or SCR-02; stays on SCR-01 on every refusal |
| SCR-02 | Admin area start page | Where the Admin lands when no other Admin area page was asked for; the entry point to the Admin area's content screens (built by issue-create and article-search) | correct password with nothing remembered, or with a remembered target outside the Admin area; a signed-in Admin opening the sign-in address | another Admin area page → SCR-03; «Вийти» → SCR-01 |
| SCR-03 | Requested Admin area page | Any other Admin area page, e.g. the list of Issues or the form to create one — owned by issue-create and article-search; in this feature only as a protected destination and as a form whose submission can meet an expired session | a direct address, a bookmark or a link inside the Admin area with a valid session; correct password on SCR-01 when this page was remembered | «Вийти» → SCR-01; an expired session → SCR-01 |
| SCR-04 | Admin area «page not found» | Tells a signed-in Admin that an Admin area address does not exist; a Visitor never reaches it (AC-04) | a signed-in Admin opening an unknown Admin area address, directly or right after signing in | the start page → SCR-02; «Вийти» → SCR-01 |
| SCR-05 | Public site page | Any page of the public site — archive, Issue page, article, search, info pages — in Ukrainian or Russian (owned by cover-archive and article-search); in this feature only to show that it never leads to the Admin area | any public address | anything public; the Admin area only if the Reader types its address by hand → SCR-01 |
| SCR-06 | Public «page not found» | The site-wide not-found page in the site's language (owned by article-search, its AC-07) | an Admin area address placed inside a public language version, e.g. under `/ru` | the archive or search → SCR-05 |

## Flows

### Flow: US-01 — Sign in with the password

```mermaid
flowchart TD
    E(["Admin opens an Admin area address without a valid Admin session"]) --> CFG{"Are the stored password value and the session secret present and valid in the server configuration?"}
    CFG -->|"no"| UN["SCR-01 Sign-in page — «sign-in is temporarily unavailable», no password is accepted"]
    CFG -->|"yes"| F["SCR-01 Sign-in page — the requested page is remembered"]
    F -->|"submits an empty field"| EM["SCR-01 «Введіть пароль» — not counted as an attempt"]
    F -->|"submits a password"| PA{"Is this address paused?"}
    PA -->|"yes"| WAIT["SCR-01 how many minutes to wait — see Flow US-05"]
    PA -->|"no"| OK{"Is the password correct?"}
    OK -->|"no"| WR["SCR-01 «Неправильний пароль» — no hint what was wrong, nothing opens"]
    OK -->|"yes"| RT{"Is the remembered target an Admin area page?"}
    RT -->|"yes"| P["SCR-03 The page the Admin asked for — signed-in mark with «Вийти»"]
    RT -->|"no target, another site, a public page"| S["SCR-02 Admin area start page — signed-in mark with «Вийти»"]
    EM -->|"tries again"| F
    WR -->|"tries again"| F
```

The Admin opens an Admin area address — a bookmark of the start page or of a deeper page — without a valid Admin session and gets the sign-in page, which remembers the page they asked for. If the stored password value or the session secret is missing, unreadable or too short, the sign-in page says that sign-in is temporarily unavailable and lets nobody in with any password; the public site keeps working. Otherwise the Admin types the password. An empty field gives «Введіть пароль» and is not counted as an attempt. If the address is paused after too many wrong attempts, the page says how many minutes to wait without checking the password (Flow US-05). A wrong password gives «Неправильний пароль» with no hint about what was wrong, and nothing of the Admin area opens. The correct password signs the Admin in: they land on the page they asked for when it is an Admin area page, and on the start page when nothing was remembered or the remembered target is anything else — another site, a public page. Either way the page shows that they are signed in, with «Вийти». An unknown Admin area address that was remembered leads, after signing in, to the Admin area «page not found» (Flow US-04).

### Flow: US-02 — Stay signed in for a week

```mermaid
flowchart TD
    O(["Admin opens any Admin area page in the browser where they signed in"]) --> V{"Is the Admin session still valid?"}
    V -->|"yes: signed in less than 7 days ago, not signed out, stored password value unchanged"| P["SCR-03 The page opens without asking for the password"]
    V -->|"no: signed in more than 7 days ago, however recently used"| EX["SCR-01 Sign-in page — note that the session has expired, the page is remembered"]
    V -->|"no: signed out or the stored password value changed"| SO["SCR-01 Sign-in page — as signed out, see Flows US-03 and US-06"]
    EX -->|"correct password"| P
    P -->|"sends a form after the 7 days ran out"| FX["SCR-01 Sign-in page — session expired, nothing was saved"]
    FX -->|"correct password"| RF["SCR-03 The same form again with everything the Admin typed — a chosen file must be chosen again"]
    RF -->|"sends it again"| SAVED(["The form is saved"])
    A(["Admin with a valid session opens the sign-in address"]) --> ST["SCR-02 Admin area start page"]
```

In the browser where they signed in, the Admin opens any Admin area page within 7 days of signing in and it opens straight away, without the password. The 7 days count from the moment of signing in, not from the last visit, so after that the next page they open shows the sign-in page with a note that the session has expired; after the correct password they land on the page they were opening. A session ended by «Вийти» or by a new stored password value shows the plain sign-in page instead (Flows US-03 and US-06). If the session runs out while the Admin is sending a form — a new Issue, an article, a Cover — nothing is saved and the sign-in page notes that the session expired; after signing in they are back on the same form with everything they typed still filled in, except a chosen file such as a Cover picture, which they choose again before sending (issue-create AC-13). A signed-in Admin who opens the sign-in address lands on the start page rather than on the form.

### Flow: US-03 — Sign out

```mermaid
flowchart TD
    P["SCR-02, SCR-03 or SCR-04 Any Admin area page, signed in"] -->|"chooses «Вийти»"| X["SCR-01 Sign-in page — signed out"]
    X -->|"opens any Admin area page in this browser"| AGAIN["SCR-01 Sign-in page — asks for the password again"]
    C(["Someone uses a copy of that session taken earlier, from any browser"]) --> DEAD["SCR-01 Sign-in page — the copy no longer opens the Admin area"]
    B(["The Admin's other browsers with their own sessions"]) --> STILL["SCR-03 Their Admin area pages keep opening"]
    FX(["A page on another site tries to sign the Admin out"]) --> NO["Refused — the Admin stays signed in, no screen changes"]
```

On any Admin area page the signed-in Admin chooses «Вийти» and lands on the sign-in page. From then on every Admin area page in that browser asks for the password again, and the ended session no longer opens anything anywhere — a copy of it someone took earlier stops working too. Sessions the Admin opened in other browsers are not affected and keep working until they are signed out there, expire or the stored password value changes. Signing out works only from the site's own page: a page on another site cannot sign the Admin out, so it changes nothing.

### Flow: US-04 — Keep Visitors out of the Admin area

```mermaid
flowchart TD
    V(["Visitor opens any Admin area address — an existing page or one that does not exist"]) --> F["SCR-01 Sign-in page — the same for every address, none of the page's content"]
    F -->|"wrong or empty password, or a paused address"| F2["SCR-01 Refused as in Flows US-01 and US-05"]
    F -->|"correct password"| EXIST{"Does the remembered Admin area page exist?"}
    EXIST -->|"yes"| P["SCR-03 The page that was asked for"]
    EXIST -->|"no"| NF["SCR-04 Admin area «page not found» — shown only to a signed-in Admin"]
    NF -->|"goes to the start page"| S["SCR-02 Admin area start page"]
    D(["Visitor triggers an Admin area action directly — by a script or from another site's page — to show admin data, change content or start paid work"]) --> R["Refused with no screen — nothing changes, no admin data, no paid work, no hint what the action does"]
```

A Visitor — a Reader who typed the address, an automated scanner, the Admin with an ended session — who opens any Admin area address gets the sign-in page and nothing of the page behind it. The page looks the same whether the address exists or not, so a Visitor cannot learn which Admin area pages exist. Wrong, empty or paused attempts are refused as in Flows US-01 and US-05. Whoever enters the correct password lands on the page that was asked for, and only then, signed in, is told when that page does not exist — with a way to the start page. Admin area actions are guarded on their own, not only through their pages: an action triggered directly, without a session — by a script, or by a form on another site's page — is refused without any screen, changes nothing, shows no admin data, starts no paid work and gives no hint about what it would have done. Admin area pages are always produced fresh for each request and cannot be shown inside another site's page; neither is a step a person can take, so the flow does not draw them.

### Flow: US-05 — Slow down password guessing

```mermaid
flowchart TD
    F["SCR-01 Sign-in page"] -->|"submits an empty field"| EM["SCR-01 «Введіть пароль» — not counted"]
    F -->|"submits a password"| PA{"Is this address paused?"}
    PA -->|"yes"| WAIT["SCR-01 how many minutes are left to wait — the password is not checked, even a correct one, the attempt is not counted and does not extend the pause"]
    PA -->|"no"| OK{"Is the password correct?"}
    OK -->|"yes"| IN["SCR-02 or SCR-03 Signed in — this address's count is cleared"]
    OK -->|"no"| N{"Is this the 5th wrong attempt from this address in the last 15 minutes?"}
    N -->|"no"| WR["SCR-01 «Неправильний пароль»"]
    N -->|"yes"| PZ["SCR-01 «Неправильний пароль» — sign-in from this address is paused for 15 minutes"]
    WAIT -->|"15 minutes after the pause started"| F
    PZ -->|"15 minutes later — 5 fresh attempts"| F
    WR -->|"tries again"| F
    O(["Someone tries from another address"]) --> F
    S(["The Admin with a valid session uses the Admin area from a paused address"]) --> KEEP["SCR-03 Admin area pages keep opening"]
```

On the sign-in page an empty field gives «Введіть пароль» and never counts. A wrong password gives «Неправильний пароль»; only wrong attempts of the last 15 minutes count, per address — one IPv4 address, or one IPv6 home-network block. The 5th wrong attempt from one address in 15 minutes starts a 15-minute pause for that address, and the sign-in page already says so on that 5th attempt. During the pause every attempt from that address gets the number of minutes left to wait; the password is not checked, so even the correct one is refused, and the refused attempt neither counts nor makes the pause longer. When the 15 minutes are over the address has 5 fresh attempts. A correct password outside a pause signs the Admin in and clears that address's count. Attempts from other addresses are checked as usual, and a pause blocks only new sign-ins: the Admin's valid session keeps working from the paused address.

### Flow: US-06 — End all sessions by changing the password

```mermaid
flowchart TD
    C(["Admin runs the site's own command with a new password — a new one, or the same one for a fresh stored value"]) --> L{"Is it 12 to 128 characters as typed?"}
    L -->|"no: shorter than 12"| SH(["The command refuses and says the password must be at least 12 characters"])
    L -->|"no: longer than 128"| LG(["The command refuses and names the 128-character limit"])
    L -->|"yes"| VAL(["The command prints the new stored value"])
    VAL --> CONF(["Admin puts the value into the server configuration through the hosting account"])
    CONF -->|"before the restart"| OLD(["The previous value stays in force"])
    CONF -->|"Admin restarts the site through the hosting account"| R(["Any Admin session opened before the restart is used"])
    R --> SO["SCR-01 Sign-in page — as signed out"]
    SO -->|"old password"| WR["SCR-01 «Неправильний пароль»"]
    SO -->|"new password"| IN["SCR-02 or SCR-03 Signed in"]
```

To change or recover the Admin password, the Admin runs the site's own command with the new password; a Cyrillic letter counts the same as a Latin one. A password shorter than 12 characters is refused with the 12-character minimum named, one longer than 128 is refused with that limit named, and no part of an accepted password is ever dropped. An accepted password gives a stored value, which the Admin puts into the server configuration through the hosting account. Nothing changes until the site restarts; after the Admin restarts it there, every Admin session opened earlier — in this browser, in other browsers, or a stolen copy — behaves as signed out and meets the sign-in page. The old password is refused as wrong and the new one lets the Admin in. The same steps recover a forgotten password; no step happens inside the Admin area. The command and the hosting account are not screens of the site, so they appear as outside steps.

### Flow: US-07 — Use the public site without a password

```mermaid
flowchart TD
    R(["Reader on the public site, in Ukrainian or Russian"]) --> P["SCR-05 Public site page — no link to the Admin area, no password field"]
    P -->|"browses the archive, issues, articles, search and info pages"| P
    P -->|"types the Admin area address under a language version, e.g. under «/ru»"| NF["SCR-06 Public «page not found» in the site's language"]
    NF -->|"follows the archive or search"| P
    P -->|"types the Admin area address by hand"| V["SCR-01 Sign-in page — the Reader is now a Visitor, see Flow US-04"]
```

A Reader browses the public site in either language — archive, Issue pages, articles, search, info pages — and never meets a password field or a link to the Admin area. The Admin area belongs to no language version: an Admin area address placed under the Russian (or any language) part of the site gives that language's ordinary «page not found», which leads back to the archive and search. Only a Reader who types the Admin area's own address by hand reaches it, and then they are a Visitor and see the sign-in page (Flow US-04).

## AC coverage

| AC | Shown by | Notes |
|---|---|---|
| AC-01 | Flow US-01 → «correct» → remembered target is an Admin area page → SCR-03; any other target → SCR-02; both with the signed-in mark | The rule «return only to an Admin area page» is the RT decision |
| AC-02 | Flow US-01 → empty field → «Введіть пароль»; wrong password → «Неправильний пароль», nothing opens | |
| AC-03 | Flow US-01 → configuration «no» → SCR-01 «sign-in is temporarily unavailable» | An existing session is not accepted either: Flow US-02's validity check fails the same way; the public site (SCR-05) is unaffected |
| AC-04 | Flow US-04 → any address → the same SCR-01 → correct password → SCR-03, or SCR-04 only once signed in | |
| AC-05 | Flow US-04 → direct action → refused with no screen | Actions have no screen; their checks are `sequences`' and `plan-tests`' job |
| AC-06 | Flow US-07 → SCR-05 without links or password; Admin area under a language version → SCR-06 | Typing the Admin address by hand leads into Flow US-04 |
| AC-07 | Flow US-05 → pause branches; another address; a valid session from a paused address | Counting rules (rolling window, empty not counted, no extension) are on the edge labels and in the prose |
| AC-08 | Flow US-02 → «valid» → SCR-03 without the password | |
| AC-09 | Flow US-02 → more than 7 days → SCR-01 with the expiry note → back to the page; expired during a form → SCR-01 → the same form refilled, file chosen again | Refined by issue-create AC-13 for files |
| AC-10 | Flow US-03 → «Вийти» → SCR-01; this browser asks again; an earlier copy is dead; other browsers unaffected | |
| AC-11 | Flow US-06 → restart → old sessions → SCR-01 as signed out → old password refused, new one signs in; before the restart the previous value stays | |
| AC-12 | Flow US-06 → length decision → refusals below 12 and above 128 | The command is not a screen of the site — outside steps, no SCR id |
