import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.ts';
import { RunError } from '../src/errors.ts';
import { parseChatCompletionStream } from '../src/providers/openai-compatible.ts';
import { MockProvider } from '../src/providers/mock.ts';
import type { LlmProvider } from '../src/providers/types.ts';
import { parseGenerateRequest } from '../src/validation.ts';

const SAMPLE = {
  briefing: 'Solana has youth unemployment, unreliable transport and seasonal flooding.',
  priorities: [{ id: 'p1', text: 'Apprenticeships' }],
  messages: [{ role: 'user', content: 'Generate recommendations' }],
};

async function readEvents(res: Response) {
  const text = await res.text();
  return text
    .split('\n\n')
    .filter(Boolean)
    .map((frame) => JSON.parse(frame.replace(/^data: /, '')));
}

function start(provider: LlmProvider) {
  const server = createApp({ provider, analyze: { stepDelayMs: 0 } });
  return new Promise<{ url: string; close: () => void }>((resolve) =>
    server.listen(0, () =>
      resolve({
        url: `http://localhost:${(server.address() as AddressInfo).port}`,
        close: () => server.close(),
      }),
    ),
  );
}

const post = (url: string, body: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('SSE endpoints', () => {
  let app: Awaited<ReturnType<typeof start>>;
  before(async () => (app = await start(new MockProvider(0))));
  after(() => app.close());

  it('analyze emits steps, priorities and run.completed with increasing seq', async () => {
    const res = await post(`${app.url}/api/analyze`, { runId: 'r1', briefing: SAMPLE.briefing });
    assert.match(res.headers.get('content-type') ?? '', /text\/event-stream/);
    const events = await readEvents(res);

    assert.deepEqual(events.map((e) => e.seq), events.map((_, i) => i + 1));
    assert.ok(events.every((e) => e.runId === 'r1'));
    assert.deepEqual(
      events.map((e) => e.type),
      ['step.started', 'step.completed', 'step.started', 'step.completed', 'priorities.proposed', 'run.completed'],
    );
    assert.equal(events[4].payload.priorities.length, 3);
  });

  it('generate streams non-empty deltas then run.completed', async () => {
    const events = await readEvents(await post(`${app.url}/api/generate`, { runId: 'r2', ...SAMPLE }));
    const deltas = events.filter((e) => e.type === 'response.delta');
    assert.ok(deltas.length > 1);
    assert.ok(deltas.map((d) => d.payload.text).join('').trim().length > 0);
    assert.equal(events.at(-1).type, 'run.completed');
  });

  it('rejects invalid input with 400 before opening a stream', async () => {
    const res = await post(`${app.url}/api/generate`, { runId: 'r3', ...SAMPLE, priorities: [] });
    assert.equal(res.status, 400);
  });
});

describe('failure handling', () => {
  it('maps provider errors to run.failed and sends nothing afterwards', async () => {
    const failing: LlmProvider = {
      async *stream() {
        yield 'partial ';
        throw new RunError('rate_limited', 'slow down', true);
      },
    };
    const app = await start(failing);
    const events = await readEvents(await post(`${app.url}/api/generate`, { runId: 'r4', ...SAMPLE }));
    app.close();
    assert.deepEqual(events.map((e) => e.type), ['response.delta', 'run.failed']);
    assert.deepEqual(events[1].payload, { code: 'rate_limited', message: 'slow down', retryable: true });
  });

  it('fails with empty_response when the model produces no text', async () => {
    const empty: LlmProvider = { async *stream() { yield '  '; } };
    const app = await start(empty);
    const events = await readEvents(await post(`${app.url}/api/generate`, { runId: 'r5', ...SAMPLE }));
    app.close();
    assert.equal(events.at(-1).type, 'run.failed');
    assert.equal(events.at(-1).payload.code, 'empty_response');
  });
});

describe('parseChatCompletionStream', () => {
  it('reassembles deltas split across arbitrary chunk boundaries', async () => {
    const raw =
      'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n' +
      'data: {"choices":[{"delta":{"content":"lo"}}]}\n\n' +
      'data: [DONE]\n\n';
    const enc = new TextEncoder().encode(raw);
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < enc.length; i += 7) c.enqueue(enc.slice(i, i + 7));
        c.close();
      },
    });
    let out = '';
    for await (const d of parseChatCompletionStream(body)) out += d;
    assert.equal(out, 'Hello');
  });
});

describe('validation', () => {
  it('requires the last message to be from the user', () => {
    assert.throws(() =>
      parseGenerateRequest({ runId: 'x', ...SAMPLE, messages: [{ role: 'assistant', content: 'hi' }] }),
    );
  });
});
