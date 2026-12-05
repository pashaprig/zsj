import { describe, expect, it } from 'vitest';
import { EmbedderUnavailable } from './index';
import { createOpenAiEmbedder } from './openai';

type FetchFn = typeof globalThis.fetch;

/** A vector of `dims` numbers whose first element identifies the input ("t<n>" -> n). */
function vectorFor(text: string, dims = 512): number[] {
  const v = new Array<number>(dims).fill(0);
  v[0] = Number(text.slice(1));
  return v;
}

/** Fake OpenAI: records every request body, answers with one vector per input. */
function fakeProvider(dims = 512) {
  const bodies: { model: string; input: string[]; dimensions: number }[] = [];
  const headers: Headers[] = [];
  const fetch: FetchFn = async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as { model: string; input: string[]; dimensions: number };
    bodies.push(body);
    headers.push(new Headers(init?.headers));
    const data = body.input.map((text, index) => ({ index, embedding: vectorFor(text, dims) }));
    return new Response(JSON.stringify({ data }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { fetch, bodies, headers };
}

const SECRET_TEXT = 'мій секретний запит про здоров’я';

async function failureOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  return undefined;
}

describe('createOpenAiEmbedder', () => {
  it('declares the model and the 512 dimensions', () => {
    const embedder = createOpenAiEmbedder({ apiKey: 'k', fetch: fakeProvider().fetch, timeoutMs: 1000 });
    expect(embedder.model).toBe('text-embedding-3-small');
    expect(embedder.dimensions).toBe(512);
  });

  it('sends model, input and dimensions with the bearer key, and returns 512-long vectors', async () => {
    const provider = fakeProvider();
    const embedder = createOpenAiEmbedder({ apiKey: 'sk-test', fetch: provider.fetch, timeoutMs: 1000 });

    const vectors = await embedder.embed(['t1', 't2']);

    expect(provider.bodies).toEqual([{ model: 'text-embedding-3-small', input: ['t1', 't2'], dimensions: 512 }]);
    expect(provider.headers[0]!.get('authorization')).toBe('Bearer sk-test');
    expect(vectors).toHaveLength(2);
    expect(vectors[0]).toHaveLength(512);
    expect(vectors[0]![0]).toBe(1);
    expect(vectors[1]![0]).toBe(2);
  });

  it('returns [] for an empty input list without making a request', async () => {
    const provider = fakeProvider();
    const embedder = createOpenAiEmbedder({ apiKey: 'k', fetch: provider.fetch, timeoutMs: 1000 });

    expect(await embedder.embed([])).toEqual([]);
    expect(provider.bodies).toHaveLength(0);
  });

  it('splits 250 inputs into three requests (100, 100, 50) and keeps input order', async () => {
    const provider = fakeProvider();
    const embedder = createOpenAiEmbedder({ apiKey: 'k', fetch: provider.fetch, timeoutMs: 1000 });
    const inputs = Array.from({ length: 250 }, (_, i) => `t${i}`);

    const vectors = await embedder.embed(inputs);

    expect(provider.bodies.map((b) => b.input.length)).toEqual([100, 100, 50]);
    expect(vectors).toHaveLength(250);
    expect(vectors.map((v) => v[0])).toEqual(Array.from({ length: 250 }, (_, i) => i));
  });

  it('honours a custom batchSize', async () => {
    const provider = fakeProvider();
    const embedder = createOpenAiEmbedder({ apiKey: 'k', fetch: provider.fetch, batchSize: 2, timeoutMs: 1000 });

    await embedder.embed(['t0', 't1', 't2']);

    expect(provider.bodies.map((b) => b.input)).toEqual([['t0', 't1'], ['t2']]);
  });

  it.each([429, 500])('turns HTTP %i into EmbedderUnavailable without the input text', async (status) => {
    const fetch: FetchFn = async () => new Response(`echo: ${SECRET_TEXT}`, { status });
    const embedder = createOpenAiEmbedder({ apiKey: 'k', fetch, timeoutMs: 1000 });

    const err = await failureOf(embedder.embed([SECRET_TEXT]));

    expect(err).toBeInstanceOf(EmbedderUnavailable);
    expect((err as Error).message).not.toContain(SECRET_TEXT);
    expect((err as Error).message).toContain(String(status));
  });

  it('turns a network error into EmbedderUnavailable without the input text', async () => {
    const fetch: FetchFn = async () => {
      throw new TypeError(`fetch failed for ${SECRET_TEXT}`);
    };
    const embedder = createOpenAiEmbedder({ apiKey: 'k', fetch, timeoutMs: 1000 });

    const err = await failureOf(embedder.embed([SECRET_TEXT]));

    expect(err).toBeInstanceOf(EmbedderUnavailable);
    expect((err as Error).message).not.toContain(SECRET_TEXT);
  });

  it('turns a timeout into EmbedderUnavailable without the input text', async () => {
    const fetch: FetchFn = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason ?? new Error('aborted')));
      });
    const embedder = createOpenAiEmbedder({ apiKey: 'k', fetch, timeoutMs: 20 });

    const err = await failureOf(embedder.embed([SECRET_TEXT]));

    expect(err).toBeInstanceOf(EmbedderUnavailable);
    expect((err as Error).message).not.toContain(SECRET_TEXT);
  });

  it('rejects vectors of the wrong length (1536) as EmbedderUnavailable', async () => {
    const embedder = createOpenAiEmbedder({ apiKey: 'k', fetch: fakeProvider(1536).fetch, timeoutMs: 1000 });

    const err = await failureOf(embedder.embed(['t1']));

    expect(err).toBeInstanceOf(EmbedderUnavailable);
  });
});
