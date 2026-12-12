import type { RunEnvelope, RunOutcome } from './models';
import { SseParser } from './sse-parser';

export interface RunStreamOptions {
  url: string;
  /** Must contain the `runId`; every event is checked against it. */
  body: { runId: string } & object;
  signal: AbortSignal;
  onEvent: (event: RunEnvelope) => void;
  fetchFn?: typeof fetch;
}

/**
 * POSTs a request and consumes the SSE response with streamed fetch.
 *
 * Guarantees:
 *  - events for another runId, or with a non-increasing `seq`, are dropped;
 *  - nothing is delivered after a terminal event (the reader is cancelled);
 *  - the returned outcome distinguishes completed / failed / interrupted / aborted
 *    so the UI never has to guess why a stream ended.
 */
export async function consumeRun(options: RunStreamOptions): Promise<RunOutcome> {
  const { url, body, signal, onEvent } = options;
  const doFetch = options.fetchFn ?? fetch;
  const { runId } = body;

  let response: Response;
  try {
    response = await doFetch(url, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify(body),
    });
  } catch {
    if (signal.aborted) return { status: 'aborted' };
    return {
      status: 'failed',
      error: { code: 'network', message: 'Could not reach the server. Check your connection.', retryable: true },
    };
  }

  if (!response.ok || !response.body) {
    const message = await readErrorMessage(response);
    return {
      status: 'failed',
      error: {
        code: `http_${response.status}`,
        message,
        retryable: response.status >= 500 || response.status === 429,
      },
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder(); // streaming mode keeps multi-byte characters intact across chunks
  const parser = new SseParser();
  let lastSeq = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      for (const data of parser.push(decoder.decode(value, { stream: true }))) {
        const event = parseEnvelope(data);
        if (!event || event.runId !== runId || event.seq <= lastSeq) continue;
        lastSeq = event.seq;
        onEvent(event);

        if (event.type === 'run.completed') return { status: 'completed' };
        if (event.type === 'run.failed') return { status: 'failed', error: event.payload };
      }
    }
  } catch {
    // reader.read() rejects on abort and on network drops
  } finally {
    reader.cancel().catch(() => {});
  }

  return signal.aborted ? { status: 'aborted' } : { status: 'interrupted' };
}

function parseEnvelope(data: string): RunEnvelope | null {
  try {
    const parsed = JSON.parse(data);
    if (
      parsed &&
      typeof parsed.runId === 'string' &&
      Number.isInteger(parsed.seq) &&
      typeof parsed.type === 'string' &&
      typeof parsed.payload === 'object' &&
      parsed.payload !== null
    ) {
      return parsed as RunEnvelope;
    }
  } catch {
    /* malformed frame: ignore */
  }
  return null;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const json = await response.json();
    if (typeof json?.error === 'string') return json.error;
  } catch {
    /* not JSON */
  }
  return `The server responded with an error (${response.status}).`;
}
