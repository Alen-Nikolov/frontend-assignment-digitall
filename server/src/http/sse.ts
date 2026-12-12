import type { ServerResponse } from 'node:http';
import type { RunEvent } from '../types.ts';

/**
 * Wraps a response as a single SSE "run". It owns the increasing `seq`, guarantees
 * that nothing is written after a terminal event, and exposes an AbortSignal that
 * fires when the client disconnects (so upstream LLM calls can be cancelled).
 */
export class RunStream {
  readonly signal: AbortSignal;
  private readonly controller = new AbortController();
  private seq = 0;
  private finished = false;
  private readonly res: ServerResponse;
  readonly runId: string;

  constructor(res: ServerResponse, runId: string) {
    this.res = res;
    this.runId = runId;
    this.signal = this.controller.signal;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    // `close` also fires after a normal end(); only treat it as a cancel if we hadn't finished.
    res.on('close', () => {
      if (!this.finished) this.controller.abort();
    });
  }

  get closed(): boolean {
    return this.finished || this.signal.aborted;
  }

  send(event: RunEvent): void {
    if (this.closed || this.res.destroyed) return;
    const frame = { runId: this.runId, seq: ++this.seq, type: event.type, payload: event.payload };
    this.res.write(`data: ${JSON.stringify(frame)}\n\n`);
  }

  complete(): void {
    this.send({ type: 'run.completed', payload: {} });
    this.end();
  }

  fail(code: string, message: string, retryable: boolean): void {
    this.send({ type: 'run.failed', payload: { code, message, retryable } });
    this.end();
  }

  private end(): void {
    if (this.finished) return;
    this.finished = true;
    this.res.end();
  }
}
