# Tracker — admin-login

> Status of every task in the epic. `implement` updates **Status** and **Step** after every
> subagent it runs (and commits them with the task), so this table shows where the run is right now.
> Status: `todo` · `in_progress` · `blocked` · `review` · `done`.
> Step: `SELECT` · `RED` · `GREEN` · `REFACTOR` · `GATE` · `REVIEW` · `COMMIT` (`—` before the task starts).
> A `blocked` row carries its reason in Step, e.g. `GATE — lint red after 3 retries`.

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| T1 | Add the password policy and the stored password value format to auth/domain | domain | Pavlo | S | — | done | COMMIT |
| T2 | Add the address key and the rolling-window pause rules to auth/domain | domain | Pavlo | S | — | done | COMMIT |
| T3 | Add session validity, the cookie value format and the return-target rule to auth/domain | domain | Pavlo | S | — | done | COMMIT |
| T4 | Declare the admin_session table and promote its staged migration pair | migration | Pavlo | S | — | done | COMMIT |
| T5 | Add the auth ports and the signIn and produceStoredPasswordValue use cases | app | Pavlo | M | T1, T2, T3 | done | COMMIT |
| T6 | Add the checkSession and signOut use cases | app | Pavlo | S | T3, T5 | done | COMMIT |
| T7 | Make auth env optional and add the config reader, keyring, scrypt hasher and in-memory attempt store | infra | Pavlo | M | T1, T5 | done | COMMIT |
| T8 | Add the Drizzle session repository with its in-process cache and startup warm-up | infra | Pavlo | M | T4, T5 | done | COMMIT |
| T9 | Add the admin:password command that prints the stored password value | ports | Pavlo | S | T10 | done | COMMIT |
| T10 | Wire the auth use cases into the module's public API and warm the session cache at startup | wiring | Pavlo | M | T6, T7, T8 | done | COMMIT |
| T11 | Add the Admin guard, the /admin response headers and the structural guard test | ports | Pavlo | M | T10 | done | COMMIT |
| T12 | Build the sign-in page SCR-01 with the signIn action and the Admin strings | ui | Pavlo | M | T11 | done | COMMIT |
| T13 | Build the Admin shell: AdminSessionBar with «Вийти», start page SCR-02 and Admin not-found SCR-04 | ui | Pavlo | M | T11, T12 | done | COMMIT |
| T14 | Build AdminForm: keep an expired form's fields in the tab and refill them after sign-in | ui | Pavlo | M | T11, T12 | done | COMMIT |
| T15 | Test that the public site never leads to the Admin area and survives a sign-in flood | tests | Pavlo | M | T12 | done | COMMIT |

**Total:** 15 tasks, ~8–9 person-days (S ≈ 0.25–0.5 d, M ≈ 0.5–1 d).
