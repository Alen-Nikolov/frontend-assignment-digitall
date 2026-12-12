import type { RunEnvelope } from './models';
import { consumeRun } from './run-stream';

const frame = (runId: string, seq: number, type: string, payload: object = {}) =>
  `data: ${JSON.stringify({ runId, seq, type, payload })}\n\n`;

/** Builds a fetch stub whose body arrives in the given chunks (strings), optionally erroring at the end. */
function fakeFetch(chunks: string[], opts: { errorAfter?: boolean; signal?: AbortSignal } = {}): typeof fetch {
  return (async () => {
    const encoder = new TextEncoder();
    let i = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (i < chunks.length) controller.enqueue(encoder.encode(chunks[i++]));
        else if (opts.errorAfter) controller.error(new TypeError('network'));
        else controller.close();
      },
    });
    return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  }) as typeof fetch;
}

async function run(chunks: string[], runId = 'r1', opts: Parameters<typeof fakeFetch>[1] = {}) {
  const events: RunEnvelope[] = [];
  const controller = new AbortController();
  const outcome = await consumeRun({
    url: '/x',
    body: { runId },
    signal: controller.signal,
    fetchFn: fakeFetch(chunks, opts),
    onEvent: (e) => events.push(e),
  });
  return { outcome, events };
}

describe('consumeRun', () => {
  it('delivers events in order and reports completion', async () => {
    const { outcome, events } = await run([
      frame('r1', 1, 'response.delta', { text: 'Hi' }),
      frame('r1', 2, 'response.delta', { text: ' there' }),
      frame('r1', 3, 'run.completed'),
    ]);
    expect(outcome).toEqual({ status: 'completed' });
    expect(events.map((e) => e.type)).toEqual(['response.delta', 'response.delta', 'run.completed']);
  });

  it('works when frames are split mid-JSON across chunks', async () => {
    const all = frame('r1', 1, 'response.delta', { text: 'héllo' }) + frame('r1', 2, 'run.completed');
    const pieces = all.match(/[\s\S]{1,5}/g)!;
    const { outcome, events } = await run(pieces);
    expect(outcome.status).toBe('completed');
    expect((events[0].payload as { text: string }).text).toBe('héllo');
  });

  it('ignores other runIds and non-increasing seq', async () => {
    const { events } = await run([
      frame('other', 1, 'response.delta', { text: 'X' }),
      frame('r1', 1, 'response.delta', { text: 'A' }),
      frame('r1', 1, 'response.delta', { text: 'dup' }),
      frame('r1', 3, 'response.delta', { text: 'B' }),
      frame('r1', 2, 'response.delta', { text: 'late' }),
      frame('r1', 4, 'run.completed'),
    ]);
    expect(events.filter((e) => e.type === 'response.delta').map((e) => (e.payload as { text: string }).text)).toEqual(['A', 'B']);
  });

  it('does not process events after a terminal event', async () => {
    const { outcome, events } = await run([
      frame('r1', 1, 'run.failed', { code: 'x', message: 'bad', retryable: true }),
      frame('r1', 2, 'response.delta', { text: 'ghost' }),
      frame('r1', 3, 'run.completed'),
    ]);
    expect(outcome).toEqual({ status: 'failed', error: { code: 'x', message: 'bad', retryable: true } });
    expect(events.length).toBe(1);
  });

  it('reports interruption when the stream closes without a terminal event', async () => {
    const { outcome } = await run([frame('r1', 1, 'response.delta', { text: 'Hi' })]);
    expect(outcome).toEqual({ status: 'interrupted' });
  });

  it('reports interruption when the connection errors mid-stream', async () => {
    const { outcome } = await run([frame('r1', 1, 'response.delta', { text: 'Hi' })], 'r1', { errorAfter: true });
    expect(outcome).toEqual({ status: 'interrupted' });
  });

  it('reports aborted (not interrupted) when the user stops', async () => {
    const controller = new AbortController();
    const fetchFn = (async (_url: string, init: RequestInit) => {
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          init.signal!.addEventListener('abort', () => c.error(new DOMException('Aborted', 'AbortError')));
        },
      });
      return new Response(body);
    }) as unknown as typeof fetch;
    const pending = consumeRun({ url: '/x', body: { runId: 'r1' }, signal: controller.signal, fetchFn, onEvent: () => {} });
    controller.abort();
    expect(await pending).toEqual({ status: 'aborted' });
  });

  it('maps HTTP errors to a failed outcome with retryability', async () => {
    const mk = (status: number) =>
      (async () => new Response(JSON.stringify({ error: 'nope' }), { status })) as unknown as typeof fetch;
    const base = { url: '/x', body: { runId: 'r1' }, signal: new AbortController().signal, onEvent: () => {} };
    const bad = await consumeRun({ ...base, fetchFn: mk(400) });
    const down = await consumeRun({ ...base, fetchFn: mk(503) });
    expect(bad).toEqual({ status: 'failed', error: { code: 'http_400', message: 'nope', retryable: false } });
    expect(down.status === 'failed' && down.error.retryable).toBeTrue();
  });
});
