import type { ChatMessage } from '../types.ts';

export interface LlmRequest {
  system: string;
  messages: ChatMessage[];
}

/**
 * Provider-agnostic contract. Handlers only know this interface; each backend
 * (OpenAI-compatible, Azure OpenAI, ...) lives in its own file and yields plain text deltas.
 * Implementations must throw `RunError` for failures the UI should present.
 */
export interface LlmProvider {
  stream(request: LlmRequest, signal: AbortSignal): AsyncIterable<string>;
}
