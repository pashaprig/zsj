---
id: T15
title: "Stop next-intl's other-language Link header, move the archive titles into messages and set metadataBase from SITE_URL"
layer: "ui"
deps: ["T10", "T11"]
blocks: []
acs: ["AC-08", "AC-11"]
files_hint: ["src/i18n/routing.ts", "src/i18n/routing.test.ts", "src/app/[locale]/archive/page.tsx", "src/app/[locale]/archive/[key]/page.tsx", "src/app/[locale]/archive/archive-pages.test.tsx", "src/app/[locale]/archive/[key]/[slug]/page.tsx", "src/app/[locale]/archive/[key]/[slug]/page.test.tsx", "messages/uk.json", "messages/ru.json"]
owner: "Pavlo"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T15 — Stop next-intl's other-language Link header, move the archive titles into messages and set metadataBase from SITE_URL

Follow-up from [review-2026-12-06.md](../_review/review-2026-12-06.md) **F1** (stage-1, AC-08, AC-11), **F2** and **F3** (stage-2).

## Problem

- **F1.** next-intl defaults `alternateLinks` to `true`, so its middleware sends `Link: <…>; rel="alternate"; hreflang=…` on every
  public page. Issue and article pages name the other variant's address whether or not it exists, and year pages name the counterpart
  unconditionally — both against AC-08, AC-11 and spec §6.1.
- **F2.** The archive titles end in a hard-coded `— ЗСЖ`, so Russian pages show «ЗСЖ» instead of «ЗОЖ», against the i18n rule in CLAUDE.md.
- **F3.** No `metadataBase`, so the article page's relative `og:image` and `canonical` resolve against a fallback host in production.

## Acceptance criteria

### AC-08 — domain invariant (one language per page)

> […] no archive or Issue page tells the Reader whether an Issue has, or lacks, a variant in the other language (issue-create AC-05)
>
> — `spec.md §5, AC-08, abridged` · full text: [spec.md](../spec.md)

### AC-11 — happy path (addresses and sharing)

> Full text: [spec.md](../spec.md) §5 AC-11 — only the archive year pages name their counterpart, and only when it exists.

## Edge cases

| Case | Behaviour |
|---|---|
| Any public page response | no `Link` header from next-intl (`routing.alternateLinks === false`) |
| Year page whose year exists in the other language | still declares the counterpart through `generateMetadata` `alternates` |
| Russian archive root / year page | title ends in «— ЗОЖ», from `messages/ru.json` |
| Relative `og:image` / `canonical` on an article page | resolved against `SITE_URL` through the article page's own `metadataBase` (not the locale layout: static pages prerender at build without env) |

## Definition of Done

- [x] `routing.test.ts` asserts `alternateLinks === false`; the article page test asserts `metadataBase` equals `SITE_URL`;
  `archive-pages.test.tsx` asserts the Ukrainian and Russian titles from messages
- [x] lint + typecheck + test + build green
