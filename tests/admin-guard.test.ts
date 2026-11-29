import { mkdtempSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * Structural guard test (feature ADR-0002): every Admin page calls requireAdminPage first; every Admin
 * server action returns through adminAction(...) and every route handler through adminRoute(...) as its
 * first statement, so the body cannot run without a session (issue-create review F11). A deliberate
 * exception needs an allow-list entry with a reason.
 */
const ALLOW: { file: string; reason: string; mustCall?: string }[] = [
  { file: 'layout.tsx', reason: 'renders no admin data; the session bar checks on its own' },
  { file: 'not-found.tsx', reason: 'reached only after a page guard let a valid session through' },
  { file: 'sign-in/page.tsx', reason: 'the sign-in form itself is open to Visitors' },
  { file: 'sign-in/actions.ts', reason: 'sign-in / sign-out are open to Visitors', mustCall: 'requireSameOrigin' },
];

const HTTP = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

type FnLike = ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression;
/** An exported value: `fn` is its function when the checker can see one, undefined for anything else. */
type Entry = { name: string; fn: FnLike | undefined };

const unwrap = (e: ts.Expression): ts.Expression => {
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isAwaitExpression(e)) e = e.expression;
  return e;
};
const asFn = (e: ts.Expression | undefined): FnLike | undefined => {
  if (!e) return undefined;
  const u = unwrap(e);
  return ts.isArrowFunction(u) || ts.isFunctionExpression(u) ? u : undefined;
};
const hasMod = (n: ts.Node, kind: ts.SyntaxKind) => (ts.canHaveModifiers(n) ? ts.getModifiers(n) ?? [] : []).some((m) => m.kind === kind);

/** Every value the file exports: function declarations, variable statements, `export { … }` lists, default exports. */
function exportedEntries(sf: ts.SourceFile): Entry[] {
  const locals = new Map<string, FnLike | undefined>();
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && st.name) locals.set(st.name.text, st);
    if (ts.isVariableStatement(st))
      for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) locals.set(d.name.text, asFn(d.initializer));
  }
  const out: Entry[] = [];
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && hasMod(st, ts.SyntaxKind.ExportKeyword)) {
      out.push({ name: hasMod(st, ts.SyntaxKind.DefaultKeyword) ? 'default' : (st.name?.text ?? 'default'), fn: st });
    } else if (ts.isVariableStatement(st) && hasMod(st, ts.SyntaxKind.ExportKeyword)) {
      for (const d of st.declarationList.declarations) out.push({ name: d.name.getText(sf), fn: asFn(d.initializer) });
    } else if (ts.isExportAssignment(st) && !st.isExportEquals) {
      const u = unwrap(st.expression);
      out.push({ name: 'default', fn: asFn(u) ?? (ts.isIdentifier(u) ? locals.get(u.text) : undefined) });
    } else if (ts.isExportDeclaration(st) && !st.isTypeOnly) {
      if (!st.exportClause) out.push({ name: '*', fn: undefined });
      else if (ts.isNamedExports(st.exportClause))
        for (const el of st.exportClause.elements) {
          if (el.isTypeOnly) continue;
          out.push({ name: el.name.text, fn: st.moduleSpecifier ? undefined : locals.get((el.propertyName ?? el.name).text) });
        }
    }
  }
  return out;
}

/** The directives of the parsed prologue: leading string-literal statements (comments are trivia, so they never hide one). */
function prologue(statements: readonly ts.Statement[]): string[] {
  const out: string[] = [];
  for (const st of statements) {
    if (!ts.isExpressionStatement(st) || !ts.isStringLiteral(st.expression)) break;
    out.push(st.expression.text);
  }
  return out;
}

/** The first thing the function does: its first statement after any directives, or the expression of an expression-bodied arrow. */
const firstThing = (fn: FnLike): ts.Node | undefined =>
  fn.body && ts.isBlock(fn.body) ? fn.body.statements.find((st) => !(ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression))) : fn.body;

const firstStatementCalls = (fn: FnLike, sf: ts.SourceFile, guard: string) => Boolean(firstThing(fn)?.getText(sf).includes(`${guard}(`));

/** The first thing is `return <wrapper>(…)` (or, for an expression-bodied arrow, `<wrapper>(…)`) — the wrapper decides whether the body runs at all. */
const firstStatementReturns = (fn: FnLike, sf: ts.SourceFile, wrapper: string) => {
  const first = firstThing(fn);
  let e: ts.Expression | undefined;
  if (first && ts.isReturnStatement(first)) e = first.expression;
  else if (first && fn.body && !ts.isBlock(fn.body)) e = fn.body;
  if (!e) return false;
  e = unwrap(e);
  return ts.isCallExpression(e) && e.expression.getText(sf) === wrapper;
};

/** Functions anywhere in the file whose own body opens with 'use server' (inline server actions). */
function inlineServerActions(sf: ts.SourceFile): { name: string; fn: FnLike }[] {
  const out: { name: string; fn: FnLike }[] = [];
  const visit = (n: ts.Node) => {
    if ((ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n)) && n.body && ts.isBlock(n.body)) {
      if (prologue(n.body.statements).includes('use server')) {
        const named = ts.isFunctionDeclaration(n) ? n.name : ts.isVariableDeclaration(n.parent) ? n.parent.name : undefined;
        out.push({ name: named?.getText(sf) ?? 'anonymous', fn: n });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Problems in one Admin source file (`rel` is its path under the Admin directory), as `<rel>: <problem>`. */
export function entryPointProblems(rel: string, text: string): string[] {
  const problems: string[] = [];
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, rel.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const base = path.posix.basename(rel);
  const entries = exportedEntries(sf);
  const isUseServer = prologue(sf.statements).includes('use server');
  const allowed = ALLOW.find((a) => a.file === rel);
  if (allowed) {
    if (allowed.mustCall) {
      for (const e of entries)
        if (!e.fn || !firstStatementCalls(e.fn, sf, allowed.mustCall)) problems.push(`${rel}: ${e.name} must call ${allowed.mustCall} first`);
    }
    return problems;
  }
  if (base === 'page.tsx') {
    for (const e of entries.filter((x) => x.name === 'default'))
      if (!e.fn || !firstStatementCalls(e.fn, sf, 'requireAdminPage')) problems.push(`${rel}: page does not call requireAdminPage first`);
  } else if (base === 'route.ts') {
    // Next treats only exports named after an HTTP method as handlers; `dynamic` & co. are config, a default export is ignored.
    const handlers = entries.filter((e) => HTTP.has(e.name));
    if (handlers.length === 0) problems.push(`${rel}: no recognised handler export (GET, POST, ...)`);
    for (const e of handlers)
      if (!e.fn || !firstStatementReturns(e.fn, sf, 'adminRoute')) problems.push(`${rel}: ${e.name} does not return adminRoute(...) first`);
  } else if (isUseServer) {
    // Every export of a 'use server' file is a callable action: each must return through adminAction.
    if (entries.length === 0) problems.push(`${rel}: no recognised export in a use server file`);
    for (const e of entries)
      if (!e.fn || !firstStatementReturns(e.fn, sf, 'adminAction')) problems.push(`${rel}: action ${e.name} does not return adminAction(...) first`);
  }
  if (!isUseServer)
    for (const a of inlineServerActions(sf))
      if (!firstStatementReturns(a.fn, sf, 'adminAction')) problems.push(`${rel}: inline server action ${a.name} does not return adminAction(...) first`);
  return problems;
}

/** Problems found under an Admin app directory, as `<relative file>: <problem>`. */
export function findUnguarded(root: string): string[] {
  return walk(root).flatMap((full) => {
    const rel = path.relative(root, full).split(path.sep).join('/');
    if (!/\.(ts|tsx)$/.test(rel) || /\.test\.tsx?$/.test(rel)) return [];
    return entryPointProblems(rel, readFileSync(full, 'utf8'));
  });
}

const ADMIN_DIR = path.resolve(process.cwd(), 'src/app/admin');

function fixture(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'admin-guard-'));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), text);
  }
  return dir;
}

describe('Admin area structural guard (AC-04, AC-05, ADR-0002)', () => {
  it('passes on the current tree', () => {
    expect(findUnguarded(ADMIN_DIR)).toEqual([]);
  });

  it('fails on a page without the guard, naming the file', () => {
    const dir = fixture({ 'issues/page.tsx': 'export default async function P() { return null; }' });
    expect(findUnguarded(dir)).toEqual(['issues/page.tsx: page does not call requireAdminPage first']);
  });

  it('fails when the guard is not the first statement', () => {
    const dir = fixture({
      'page.tsx': "export default async function P() { const d = await load(); await requireAdminPage('/admin'); return d; }",
    });
    expect(findUnguarded(dir)).toHaveLength(1);
  });

  it('fails on an unguarded server action and route handler', () => {
    const dir = fixture({
      'issues/actions.ts': "'use server';\nexport async function save() { return 1; }",
      'api/route.ts': 'export async function POST() { return new Response(); }',
    });
    expect(findUnguarded(dir).sort()).toEqual([
      'api/route.ts: POST does not return adminRoute(...) first',
      'issues/actions.ts: action save does not return adminAction(...) first',
    ]);
  });

  it('fails on the bare guard-and-branch form, whose branch can be dropped unnoticed', () => {
    const dir = fixture({
      'x/actions.ts': "'use server';\nexport async function del() { const s = await requireAdminAction(); return remove(); }",
      'x/route.ts': 'export async function POST() { const s = await requireAdminAction(); return new Response(); }',
    });
    expect(findUnguarded(dir).sort()).toEqual([
      'x/actions.ts: action del does not return adminAction(...) first',
      'x/route.ts: POST does not return adminRoute(...) first',
    ]);
  });

  it('accepts guarded pages, actions and routes', () => {
    const dir = fixture({
      'x/page.tsx': "export default async function P() { await requireAdminPage('/admin/x'); return null; }",
      'x/actions.ts': "'use server';\nexport async function save(p, fd) { return adminAction(async () => write(fd)); }",
      'x/route.ts': 'export async function GET(req) { return adminRoute(async () => new Response()); }',
    });
    expect(findUnguarded(dir)).toEqual([]);
  });

  it('requires the sign-in actions to call requireSameOrigin first', () => {
    const dir = fixture({ 'sign-in/actions.ts': "'use server';\nexport async function signInAction() { return 1; }" });
    expect(findUnguarded(dir)).toEqual(['sign-in/actions.ts: signInAction must call requireSameOrigin first']);
  });
});

describe('entryPointProblems: every export form of an Admin entry point (T31, review R2)', () => {
  const route = (src: string) => entryPointProblems('x/route.ts', src);
  const action = (src: string) => entryPointProblems('x/actions.ts', src);
  const routeBad = (name: string) => [`x/route.ts: ${name} does not return adminRoute(...) first`];
  const actionBad = (name: string) => [`x/actions.ts: action ${name} does not return adminAction(...) first`];
  const NO_HANDLER = ['x/route.ts: no recognised handler export (GET, POST, ...)'];

  it('flags an unguarded exported arrow function handler', () => {
    expect(route('export const POST = async () => Response.json({});')).toEqual(routeBad('POST'));
  });

  it('flags an unguarded handler exported through an export list', () => {
    expect(route('async function h() { return Response.json({}); }\nexport { h as GET };')).toEqual(routeBad('GET'));
  });

  it('flags a route file whose only export is default: Next does not treat it as a handler', () => {
    expect(route('export default async function () { return Response.json({}); }')).toEqual(NO_HANDLER);
  });

  it("flags an unguarded action after a header comment before 'use server'", () => {
    expect(action("/** header */\n'use server';\nexport async function del() {}")).toEqual(actionBad('del'));
  });

  it('flags an unguarded exported arrow function action', () => {
    expect(action("'use server';\nexport const del = async () => {};")).toEqual(actionBad('del'));
  });

  it("flags an inline 'use server' function that does not return through adminAction", () => {
    const src = "export default function P() {\n  async function del() {\n    'use server';\n    await remove();\n  }\n  return del;\n}";
    expect(entryPointProblems('x/page.tsx', src)).toContain('x/page.tsx: inline server action del does not return adminAction(...) first');
  });

  it('flags a route or use-server file with no recognisable export', () => {
    expect(route('const x = 1;')).toEqual(NO_HANDLER);
    expect(action("'use server';\nconst x = 1;")).toEqual(['x/actions.ts: no recognised export in a use server file']);
  });

  it('accepts the same forms written through adminRoute / adminAction', () => {
    expect(route('export const POST = (req: Request) => adminRoute(async () => Response.json({}));')).toEqual([]);
    expect(
      route('export const dynamic = "force-dynamic";\nconst h = async () => { return adminRoute(async () => Response.json({})); };\nexport { h as GET };'),
    ).toEqual([]);
    expect(action("/** header */\n'use server';\nexport async function del() { return adminAction(async () => 1); }")).toEqual([]);
    expect(action("'use server';\nexport const del = async () => { return adminAction(async () => 1); };")).toEqual([]);
    const inline = "export default async function P() {\n  await requireAdminPage('/admin/x');\n  async function del() {\n    'use server';\n    return adminAction(async () => 1);\n  }\n  return del;\n}";
    expect(entryPointProblems('x/page.tsx', inline)).toEqual([]);
  });
});

describe('/admin response headers (sad.md §8 Caching and framing)', () => {
  it('sets no-store, DENY, frame-ancestors none and noindex for every /admin path', async () => {
    const config = (await import('../next.config')).default;
    const rules = await config.headers!();
    const admin = rules.filter((r) => r.source === '/admin' || r.source === '/admin/:path*');
    expect(admin.map((r) => r.source).sort()).toEqual(['/admin', '/admin/:path*']);
    for (const rule of admin) {
      const h = Object.fromEntries(rule.headers.map((x) => [x.key.toLowerCase(), x.value]));
      expect(h['cache-control']).toBe('no-store');
      expect(h['x-frame-options']).toBe('DENY');
      expect(h['content-security-policy']).toBe("frame-ancestors 'none'");
      expect(h['x-robots-tag']).toBe('noindex');
    }
  });

  it('keeps src/proxy.ts out of /admin', () => {
    expect(readFileSync(path.resolve(process.cwd(), 'src/proxy.ts'), 'utf8')).toContain('(?!api|admin|');
  });
});
