import { sleep } from '../util.ts';
import type { LlmProvider, LlmRequest } from './types.ts';

/** Offline provider for tests and demos without an API key (LLM_PROVIDER=mock). */
export class MockProvider implements LlmProvider {
  private readonly delayMs: number;

  constructor(delayMs = 25) {
    this.delayMs = delayMs;
  }

  async *stream(request: LlmRequest, signal: AbortSignal): AsyncIterable<string> {
    const last = request.messages[request.messages.length - 1]?.content ?? '';
    const reply =
      `## Recommendations (mock)\n\nThis is a **mock** response so the app works without an API key.\n\n` +
      `1. First priority: start small and measure results.\n2. Second priority: reuse existing assets.\n` +
      `3. Third priority: plan for limited delivery capacity.\n\n> You asked: ${last.slice(0, 120)}\n`;
    for (const token of reply.match(/\S+\s*/g) ?? []) {
      await sleep(this.delayMs, signal);
      yield token;
    }
  }
}
