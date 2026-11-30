import { describe, expect, it } from 'vitest';
import { produceStoredPasswordValue } from '../src/modules/auth';
import { runAdminPassword, type AdminPasswordIo } from './admin-password';

function io(entries: (string | null)[], opts: { isTTY?: boolean } = {}) {
  const out: string[] = [];
  const err: string[] = [];
  let reads = 0;
  const value: AdminPasswordIo = {
    isTTY: opts.isTTY ?? true,
    readSecret: async (prompt) => {
      err.push(prompt);
      reads++;
      return entries.shift() ?? null;
    },
    stdout: { write: (s) => void out.push(s) },
    stderr: { write: (s) => void err.push(s) },
    produce: produceStoredPasswordValue,
  };
  return { value, out, err, reads: () => reads };
}

const GOOD = 'correct horse battery';

describe('admin:password (contracts/cli.md, AC-12)', () => {
  it('O-1: refuses without an interactive terminal and reads nothing', async () => {
    const t = io([GOOD, GOOD], { isTTY: false });
    expect(await runAdminPassword(t.value)).toBe(1);
    expect(t.reads()).toBe(0);
    expect(t.out).toEqual([]);
    expect(t.err.join('')).toContain('Потрібен інтерактивний термінал');
  });

  it('O-2: refuses when the two entries differ', async () => {
    const t = io([GOOD, `${GOOD}!`]);
    expect(await runAdminPassword(t.value)).toBe(1);
    expect(t.out).toEqual([]);
    expect(t.err.join('')).toContain('Паролі не збігаються');
  });

  it.each([['11 characters', 'a'.repeat(11)], ['empty', '']])('O-3: refuses %s, naming the limit 12', async (_l, pw) => {
    const t = io([pw, pw]);
    expect(await runAdminPassword(t.value)).toBe(1);
    expect(t.out).toEqual([]);
    expect(t.err.join('')).toContain('щонайменше 12 символів');
  });

  it('O-4: refuses 129 characters, naming the limit 128', async () => {
    const pw = 'a'.repeat(129);
    const t = io([pw, pw]);
    expect(await runAdminPassword(t.value)).toBe(1);
    expect(t.out).toEqual([]);
    expect(t.err.join('')).toContain('не довше 128 символів');
  });

  it('O-5: prints exactly one ADMIN_PASSWORD_HASH line on stdout and the hint on stderr', async () => {
    const t = io([GOOD, GOOD]);
    expect(await runAdminPassword(t.value)).toBe(0);
    expect(t.out).toHaveLength(1);
    expect(t.out[0]).toMatch(/^ADMIN_PASSWORD_HASH=scrypt:16384:8:1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+\n$/);
    expect(t.err.join('')).toContain('перезапустіть сайт');
  });

  it('O-5: accepts 12 Cyrillic letters and keeps surrounding spaces', async () => {
    expect(await runAdminPassword(io(['ї'.repeat(12), 'ї'.repeat(12)]).value)).toBe(0);
    expect(await runAdminPassword(io([' abc def gh ', ' abc def gh ']).value)).toBe(0);
  });

  it('gives two different values for the same password', async () => {
    const a = io([GOOD, GOOD]);
    const b = io([GOOD, GOOD]);
    await runAdminPassword(a.value);
    await runAdminPassword(b.value);
    expect(a.out[0]).not.toBe(b.out[0]);
  });

  it.each([[[null]], [[GOOD, null]]])('O-6: exits 130 when interrupted at a prompt', async (entries) => {
    const t = io(entries);
    expect(await runAdminPassword(t.value)).toBe(130);
    expect(t.out).toEqual([]);
  });

  it('never echoes the password to either stream', async () => {
    for (const [a, b] of [[GOOD, GOOD], ['short secret', 'short secret'], ['mismatch-one-1', 'mismatch-one-2']]) {
      const t = io([a!, b!]);
      await runAdminPassword(t.value);
      expect([...t.out, ...t.err].join('')).not.toContain(a!);
    }
  });
});
