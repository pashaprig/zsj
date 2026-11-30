/**
 * npm run test:load — QG-2b (admin-login sad.md §10, spec §6): while sign-in receives 10 wrong
 * attempts per second for 60 s, each from a different address (so none hits a pause), public page
 * latency p95 must stay ≤ 1 s. Runs before release against a built standalone server
 * (`npm run build && npm start`, with ADMIN_PASSWORD_HASH / SESSION_SECRET set); not part of
 * `npm test` or CI. Dependency-free: Node's fetch drives both the flood and the measurement.
 *
 * Env: LOAD_BASE_URL (http://localhost:3000) · LOAD_DURATION_S (60) · LOAD_RATE (10) ·
 *      LOAD_PUBLIC_PATH (/) · LOAD_P95_LIMIT_MS (1000)
 */
const BASE = process.env.LOAD_BASE_URL ?? 'http://localhost:3000';
const DURATION_S = Number(process.env.LOAD_DURATION_S ?? 60);
const RATE = Number(process.env.LOAD_RATE ?? 10);
const PUBLIC_PATH = process.env.LOAD_PUBLIC_PATH ?? '/';
const P95_LIMIT_MS = Number(process.env.LOAD_P95_LIMIT_MS ?? 1000);

const htmlUnescape = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** The hidden `$ACTION_*` fields React renders so the sign-in form works without JavaScript. */
async function signInActionFields(): Promise<[string, string][]> {
  const html = await (await fetch(`${BASE}/admin/sign-in`)).text();
  const fields: [string, string][] = [];
  for (const tag of html.match(/<input[^>]*>/g) ?? []) {
    const name = /name="(\$ACTION[^"]*)"/.exec(tag)?.[1];
    if (name) fields.push([htmlUnescape(name), htmlUnescape(/value="([^"]*)"/.exec(tag)?.[1] ?? '')]);
  }
  if (fields.length === 0) throw new Error('no $ACTION fields on /admin/sign-in — is the server running the built app?');
  return fields;
}

function percentile(sorted: number[], p: number): number {
  return sorted.length === 0 ? NaN : sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)]!;
}

async function main(): Promise<void> {
  const actionFields = await signInActionFields();
  const endAt = Date.now() + DURATION_S * 1000;
  const flood = { sent: 0, wrong: 0, other: 0, failed: 0 };
  const inFlight: Promise<void>[] = [];

  const attempt = async (i: number) => {
    const body = new FormData();
    for (const [k, v] of actionFields) body.append(k, v);
    body.set('password', `wrong password ${i}`);
    body.set('next', '/admin');
    try {
      const res = await fetch(`${BASE}/admin/sign-in`, {
        method: 'POST',
        body,
        redirect: 'manual',
        // A browser posting the form sends its Origin; X-Real-IP is what nginx sets per visitor.
        headers: { Origin: new URL(BASE).origin, 'X-Real-IP': `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}` },
      });
      const text = await res.text();
      if (text.includes('Неправильний пароль')) flood.wrong++;
      else flood.other++;
    } catch {
      flood.failed++;
    }
  };

  const ticker = setInterval(() => {
    if (Date.now() >= endAt) return;
    inFlight.push(attempt(flood.sent++));
  }, 1000 / RATE);

  const latencies: number[] = [];
  let publicErrors = 0;
  while (Date.now() < endAt) {
    const start = performance.now();
    try {
      const res = await fetch(`${BASE}${PUBLIC_PATH}`);
      await res.arrayBuffer();
      if (!res.ok) publicErrors++;
    } catch {
      publicErrors++;
    }
    latencies.push(performance.now() - start);
    await new Promise((r) => setTimeout(r, 100));
  }
  clearInterval(ticker);
  await Promise.all(inFlight);

  latencies.sort((a, b) => a - b);
  const p95 = percentile(latencies, 0.95);
  console.log(
    JSON.stringify(
      {
        durationS: DURATION_S,
        signIn: { ...flood, perSecond: +(flood.sent / DURATION_S).toFixed(1) },
        public: { path: PUBLIC_PATH, requests: latencies.length, errors: publicErrors, p50Ms: +percentile(latencies, 0.5).toFixed(1), p95Ms: +p95.toFixed(1) },
        limitMs: P95_LIMIT_MS,
      },
      null,
      2,
    ),
  );
  if (flood.wrong === 0) console.warn('warning: no attempt reached the password check — is the auth configuration available?');
  if (!(p95 <= P95_LIMIT_MS) || publicErrors > 0) {
    console.error(`FAIL: public p95 ${p95.toFixed(1)} ms (limit ${P95_LIMIT_MS} ms), ${publicErrors} public errors`);
    process.exitCode = 1;
  } else {
    console.log(`PASS: public p95 ${p95.toFixed(1)} ms ≤ ${P95_LIMIT_MS} ms`);
  }
}

await main();

export {};
