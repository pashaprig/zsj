/**
 * npm run admin:password — print the stored Admin password value for ADMIN_PASSWORD_HASH
 * (docs/features/admin-login/contracts/cli.md). Runs on the Admin's own computer only; reads no
 * configuration and no database. stdout carries only the success line, so
 * `npm run --silent admin:password >> .env` appends a valid line.
 */
import { pathToFileURL } from 'node:url';
import { produceStoredPasswordValue, type ProduceResult } from '../src/modules/auth';

export type AdminPasswordIo = {
  isTTY: boolean;
  /** Reads one entry without echo; null when the Admin pressed Ctrl+C. */
  readSecret: (prompt: string) => Promise<string | null>;
  stdout: { write: (s: string) => void };
  stderr: { write: (s: string) => void };
  produce: (password: string) => Promise<ProduceResult>;
};

const MESSAGES = {
  notTty: 'Потрібен інтерактивний термінал: пароль не можна передати через pipe чи файл.\n',
  mismatch: 'Паролі не збігаються. Нічого не створено.\n',
  tooShort: (limit: number) => `Пароль має бути щонайменше ${limit} символів.\n`,
  tooLong: (limit: number) => `Пароль має бути не довше ${limit} символів.\n`,
  done: 'Додайте цей рядок у конфігурацію сервера й перезапустіть сайт — до перезапуску діє попередній пароль.\n',
};

/** The whole command as a function of its I/O → exit code (0 / 1 / 130). */
export async function runAdminPassword(io: AdminPasswordIo): Promise<number> {
  if (!io.isTTY) {
    io.stderr.write(MESSAGES.notTty);
    return 1;
  }
  const first = await io.readSecret('Новий пароль Admin: ');
  if (first === null) return 130;
  const second = await io.readSecret('Повторіть пароль: ');
  if (second === null) return 130;
  if (first !== second) {
    io.stderr.write(MESSAGES.mismatch);
    return 1;
  }
  const result = await io.produce(first);
  if (!result.ok) {
    io.stderr.write(result.reason === 'too_short' ? MESSAGES.tooShort(result.limit) : MESSAGES.tooLong(result.limit));
    return 1;
  }
  io.stderr.write(MESSAGES.done);
  io.stdout.write(`ADMIN_PASSWORD_HASH=${result.value}\n`);
  return 0;
}

/** One line from a raw-mode terminal, without echo; only the final line ending is dropped. */
function readSecretFromTerminal(prompt: string): Promise<string | null> {
  const stdin = process.stdin;
  process.stderr.write(prompt);
  return new Promise((resolve) => {
    let value = '';
    const finish = (result: string | null) => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stderr.write('\n');
      resolve(result);
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\u0003') return finish(null); // Ctrl+C
        if (ch === '\r' || ch === '\n' || ch === '\u0004') return finish(value);
        if (ch === '\u007f' || ch === '\b') value = [...value].slice(0, -1).join('');
        else value += ch;
      }
    };
    stdin.setEncoding('utf8');
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

async function main(): Promise<void> {
  process.on('SIGINT', () => process.exit(130));
  process.exitCode = await runAdminPassword({
    isTTY: Boolean(process.stdin.isTTY),
    readSecret: readSecretFromTerminal,
    stdout: process.stdout,
    stderr: process.stderr,
    produce: produceStoredPasswordValue,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
