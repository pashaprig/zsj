---
slug: issue-create
date: 2026-11-29
triage: regression
acs: [AC-02, AC-03, AC-04, AC-06]
commit: aa6f75c
recurrence_of: none
---

# Fix: every Admin refusal answered 500 in the production build

## Symptom

In the production build (`npm run build` + `npm start`), when the Admin sends a form the site should refuse, they expect a 4xx
answer that names the reason. Instead they get `500 {"error":{"code":"internal_error"}}`. This happens for a malformed number
(AC-02), a web page renamed `.jpg` (AC-03), an Issue that already exists (AC-04) and a second variant in a language that already
has one (AC-06). The successful requests (AC-01, AC-05, AC-08, AC-12) behaved correctly. Every Admin hit it on every refusal, from
the first build that had the startup Cover sweep (`c2d91bd`). Found by the `ship` run on 2026-11-29, not by the tests.

## Root cause

[`instrumentation-node.ts`](../../../../src/instrumentation-node.ts) calls `sweepCovers()` at startup. That builds the
process-wide `IssuesAdmin` on `globalThis` ([`compose.ts:153`](../../../../src/modules/issues/infra/compose.ts)) from the
instrumentation bundle, which has its own copy of `src/shared/errors`. The route handlers reuse that instance, so the
`ValidationError` / `ConflictError` it throws belong to the *other* copy of the classes. As a result,
`toErrorResponse`'s `err instanceof AppError` ([`errors/index.ts`](../../../../src/shared/errors/index.ts)) was false. Vitest
loads one module instance, so no test could see two copies. The fix brands every `AppError` with a `Symbol.for` key and decides
`instanceof` by the brand plus the class's stable `code`. That also covers the delete action's `instanceof ConflictError` /
`NotFoundError` checks and `compose.ts`'s `instanceof ValidationError` check.

## The pinning test

`src/shared/errors/index.test.ts` › «errors thrown by another loaded copy of this module» is a unit test. It loads a second copy
of the module via `vi.resetModules()` and a dynamic import. RED run before the fix:

> `AssertionError: expected { status: 500, …(1) } to deeply equal { status: 409, …(1) }`
>
> `AssertionError: expected ConflictError: Conflict { …(3) } to be an instance of ConflictError`

After the fix, the full gate is green (lint, typecheck, 720 / 720). The production build was re-run against a PGlite-backed
Postgres, and the same requests now answer as follows:
- AC-03 → `400 validation_error`, `covers[ru].reason = unsupported_type`
- AC-02 → `400`, `fields[number].rule = number_format`
- AC-04 → `409 conflict`, `issue_exists`, `holder_key 2026-11`
- AC-06 → `409 conflict`, `language_taken`

## Spec patch

None — the spec was right. AC-02, AC-03, AC-04 and AC-06 each already require the site to tell the Admin the reason, and all four
were re-verified against the production build.

## Follow-ups

- In the production build, `err.name` is `""`: `new.target.name` is minified away, so `issues.upload.failed` logs
  `"error":""`. Log `err.code` (or the class's static `code`) when the error is an `AppError`.
- The standalone output misses sharp's libvips libraries on Windows. `.next/standalone/node_modules/@img/sharp-win32-x64/lib/`
  gets only the `.node` file, without `libvips-42.dll` / `libvips-cpp-*.dll`, so the site fails to boot. The startup hook loads
  sharp. Check the Linux VPS build at the deploy step. A likely fix is `outputFileTracingIncludes` for `node_modules/@img/**` in
  `next.config.ts`.
- Add a check after `npm run build` that boots the build and sends one refused request. Only a real build has more than one copy
  of a module, so a bug like this one stays invisible to Vitest.
