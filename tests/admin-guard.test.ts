import { mkdtempSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * Structural guard test (feature ADR-0002): every Admin page calls requireAdminPage and every Admin
 * action / route handler calls requireAdminAction as its first statement. A deliberate exception
 * needs an allow-list entry with a reason.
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

type Fn = { name: string; body: ts.Block | undefined };

function exportedFunctions(sf: ts.SourceFile, onlyDefault: boolean): Fn[] {
  const out: Fn[] = [];
  for (const st of sf.statements) {
    if (!ts.isFunctionDeclaration(st)) continue;
    const mods = ts.getModifiers(st) ?? [];
    const exported = mods.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    const isDefault = mods.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
    if (!exported || (onlyDefault && !isDefault)) continue;
    out.push({ name: st.name?.text ?? 'default', body: st.body });
  }
  return out;
}

const firstStatementCalls = (fn: Fn, sf: ts.SourceFile, guard: string) =>
  Boolean(fn.body?.statements[0]?.getText(sf).includes(`${guard}(`));

/** Problems found under an Admin app directory, as `<relative file>: <problem>`. */
export function findUnguarded(root: string): string[] {
  const problems: string[] = [];
  for (const full of walk(root)) {
    const rel = path.relative(root, full).split(path.sep).join('/');
    if (!/\.(ts|tsx)$/.test(rel) || /\.test\.tsx?$/.test(rel)) continue;
    const text = readFileSync(full, 'utf8');
    const sf = ts.createSourceFile(full, text, ts.ScriptTarget.Latest, true, rel.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const base = path.posix.basename(rel);
    const isUseServer = /^\s*['"]use server['"]/.test(text);
    const allowed = ALLOW.find((a) => a.file === rel);
    if (allowed) {
      if (allowed.mustCall) {
        for (const fn of exportedFunctions(sf, false))
          if (!firstStatementCalls(fn, sf, allowed.mustCall)) problems.push(`${rel}: ${fn.name} must call ${allowed.mustCall} first`);
      }
      continue;
    }
    if (base === 'page.tsx') {
      for (const fn of exportedFunctions(sf, true))
        if (!firstStatementCalls(fn, sf, 'requireAdminPage')) problems.push(`${rel}: page does not call requireAdminPage first`);
    } else if (base === 'route.ts') {
      for (const fn of exportedFunctions(sf, false).filter((f) => HTTP.has(f.name)))
        if (!firstStatementCalls(fn, sf, 'requireAdminAction')) problems.push(`${rel}: ${fn.name} does not call requireAdminAction first`);
    } else if (isUseServer) {
      for (const fn of exportedFunctions(sf, false))
        if (!firstStatementCalls(fn, sf, 'requireAdminAction')) problems.push(`${rel}: action ${fn.name} does not call requireAdminAction first`);
    }
  }
  return problems;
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
      'api/route.ts: POST does not call requireAdminAction first',
      'issues/actions.ts: action save does not call requireAdminAction first',
    ]);
  });

  it('accepts guarded pages, actions and routes', () => {
    const dir = fixture({
      'x/page.tsx': "export default async function P() { await requireAdminPage('/admin/x'); return null; }",
      'x/actions.ts': "'use server';\nexport async function save() { const s = await requireAdminAction(); return s; }",
      'x/route.ts': 'export async function GET() { if ((await requireAdminAction()) === SESSION_ENDED) return refuseRoute(); }',
    });
    expect(findUnguarded(dir)).toEqual([]);
  });

  it('requires the sign-in actions to call requireSameOrigin first', () => {
    const dir = fixture({ 'sign-in/actions.ts': "'use server';\nexport async function signInAction() { return 1; }" });
    expect(findUnguarded(dir)).toEqual(['sign-in/actions.ts: signInAction must call requireSameOrigin first']);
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
