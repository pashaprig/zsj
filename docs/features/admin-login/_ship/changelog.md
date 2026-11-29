# Changelog — admin-login

## admin-login — one password locks the whole Admin area

**What:** The Admin area at `/admin` is now closed to everyone except the Admin:
- the Admin signs in with one password, with no username, and stays signed in for 7 days in that browser;
- «Вийти» ends that session everywhere, including any copy of it taken earlier;
- every Admin page and every Admin action checks the session on its own. A Visitor who calls an action directly gets
  `401` and learns nothing about what the action would have done;
- after 5 wrong attempts from one address, sign-in pauses for 15 minutes for that address only. An IPv6 address counts
  by its /64 block;
- a new stored password value in the server configuration ends every Admin session once the site restarts. The same step
  recovers a forgotten password.

Readers notice nothing: no public page links to the Admin area or asks for a password.

**Why:** Every content step of the roadmap (issue-create, article-search) lives behind the Admin area. Without a lock, anyone
who guessed the address could change issues or spend the paid search budget ([spec](../spec.md) §1). The key decisions:
- Sessions are server records behind an opaque cookie. Sign-out and a password change can therefore end them at once
  ([ADR-0001](../adr/0001-keep-admin-sessions-as-server-records-behind-an-opaque-cookie.md)).
- Every Admin page, action and route handler checks the session itself. Nothing relies on a page-level lock only
  ([ADR-0002](../adr/0002-check-the-admin-session-in-every-admin-page-and-action.md)).

**How to use:**
1. On your own computer, in the repository, run `npm run admin:password`. Enter the password twice: 12–128 characters, where
   a Cyrillic letter counts as one. The command prints one line, `ADMIN_PASSWORD_HASH=scrypt:…`
   ([cli.md](../contracts/cli.md)).
2. Put that line and a `SESSION_SECRET` of at least 32 random characters into the server's env file, then restart the site.
3. Open `/admin`. You are sent to `/admin/sign-in`, and after the password you land on the page you asked for.

To change the password, or to recover a forgotten one, repeat steps 1–2. Every open session ends at the restart.

**Operational notes:**
- Migration: `drizzle/0001_create_admin_session.sql` adds the `admin_session` table. Apply it on deploy with
  `npm run db:migrate`, before `0002_create_issue` from issue-create. It reverts cleanly with `npm run db:down`
  (`drizzle/down/0001_create_admin_session.down.sql`).
- Config: `ADMIN_PASSWORD_HASH` and `SESSION_SECRET` are new, see `.env.example`. Keep them in the env file outside the deploy
  directory, readable only by the app's user. If either is missing, unreadable or too short, the site still starts and the
  public part works, but sign-in shows «temporarily unavailable» and no session is accepted.
- nginx (roadmap step 6): set `proxy_set_header X-Real-IP $remote_addr` on every location, so that the client's own header is
  always overwritten. The pause counts addresses only by this header ([sad](../sad.md) §7). If nginx is not the only proxy in
  front, the pause breaks. This is open question spec §8, due before deploy.
- One process only: the pause counters and the session cache live in memory. A restart clears the pause counters. Before
  running a second process, move both to the database.
- Logs: `auth.sign_in.refused`, `auth.pause.started`, `auth.config.unavailable` and `auth.client_address.missing` go to stdout
  (journald, 30-day retention). No password, token or secret is ever logged.
- Rollback: `npm run db:down` (run it after issue-create's down, if that was applied) and revert the deploy. Without this
  feature, `/admin` is unprotected, so do not keep issue-create deployed without it.

**Acceptance criteria delivered:** AC-01 through AC-12: sign-in with a safe return address; neutral error messages;
unavailable rather than open when the configuration is bad; the sign-in form for every Admin address to a Visitor; refused
actions; a public site with no trace of the Admin area; the per-address pause; the 7-day session counted from sign-in, with
what the Admin typed kept after an expiry; sign-out of every copy; a password change that ends every session; the 12–128
character rule.

**Verified on 2026-11-29** against the production build (`npm run build` + the standalone server, Postgres served by PGlite):
- AC-04: `/admin`, `/admin/issues` and the non-existent `/admin/no-such-page` → `307` to `/admin/sign-in?next=…`, no Admin
  content; `Cache-Control: no-store`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`.
- AC-02: empty → «Введіть пароль»; wrong → «Неправильний пароль»; no cookie in either case.
- AC-01: the correct password with `next=/admin/issues` → `303` to `/admin/issues`, cookie set. `next=https://evil.example/x`
  and `next=/ru` → `/admin`.
- AC-08: `/admin/issues` with the session → `200`, the list of Issues. `/admin/no-such-page` → `404` for the signed-in Admin.
- AC-05: `POST /admin/api/issues`, `PUT /admin/api/variants/x/cover` and `GET /admin/covers/x/thumb` without a session → `401`
  `{"error":{"code":"unauthorized","message":"Session ended"}}`.
- Cross-site: a sign-in sent with `Origin: https://evil.example` was refused and no cookie was set. Next.js answers a forged
  Server Action with a bare `500` (its own «Invalid Server Actions request»), not a `403`.
- AC-07: after 5 wrong attempts from 198.51.100.7, a 6th with the correct password → «Забагато спроб. Спробуйте через
  15 хвилин.», no cookie. The correct password from 198.51.100.8 → signed in. A valid session used from the paused address
  → `200`.
- AC-06: `/`, `/ru` and `/subscription` have no link to `/admin` and no password field; `/ru/admin` → `404`.
- AC-10: «Вийти» → `303` to `/admin/sign-in`, cookie cleared. The earlier copy of that cookie no longer opens `/admin/issues`.
  A second session from another sign-in still works.
- AC-11: restarted with a new stored value. The session from before → `307` to sign-in; the old password → «Неправильний
  пароль»; the new one → signed in.
- AC-12: `admin:password` refused an 11-character password that includes Cyrillic («щонайменше 12 символів») and a
  129-character one («не довше 128 символів»); a valid one printed `ADMIN_PASSWORD_HASH=scrypt:16384:8:1:…`.

Covered by tests only in this run: AC-03 (bad configuration) and AC-09 (7-day expiry, keeping what the Admin typed).
Deferred to the deploy step (roadmap step 6): the sign-in flood load test (`npm run test:load`, spec §6) on the real VPS,
and confirming that nginx is the only proxy (spec §8). Windows-only workaround used for this run: sharp's libvips DLLs were
copied into `.next/standalone` by hand (issue-create [fix record](../../issue-create/_fixes/2026-11-29-cross-bundle-errors.md),
Follow-ups).
