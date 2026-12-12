import { RunError } from '../errors.ts';
import type { LlmProvider, LlmRequest } from './types.ts';

export interface OpenAiCompatibleOptions {
  baseUrl: string;
  apiKey: string;
  model: string;
  fetch?: typeof fetch;
}

/**
 * Works with any "chat/completions" streaming endpoint: Groq, Gemini (OpenAI-compat),
 * OpenRouter, Ollama, LM Studio, and the OpenAI API itself.
 * Azure OpenAI uses the same wire format but a different URL/auth header, so it would
 * be a sibling file (azure-openai.ts) reusing `parseChatCompletionStream`.
 */
export class OpenAiCompatibleProvider implements LlmProvider {
  private readonly options: OpenAiCompatibleOptions;

  constructor(options: OpenAiCompatibleOptions) {
    this.options = options;
  }

  async *stream(request: LlmRequest, signal: AbortSignal): AsyncIterable<string> {
    const { baseUrl, apiKey, model } = this.options;
    const doFetch = this.options.fetch ?? fetch;

    let response: Response;
    try {
      response = await doFetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model,
          stream: true,
          messages: [{ role: 'system', content: request.system }, ...request.messages],
        }),
      });
    } catch (err) {
      if (signal.aborted) throw err;
      throw new RunError('provider_unreachable', 'Could not reach the language model provider.', true);
    }

    if (!response.ok) throw await toRunError(response);
    if (!response.body) throw new RunError('provider_error', 'Provider returned no body.', true);

    yield* parseChatCompletionStream(response.body);
  }
}

async function toRunError(response: Response): Promise<RunError> {
  const detail = await response.text().then((t) => t.slice(0, 300)).catch(() => '');
  const { status } = response;
  if (status === 401 || status === 403) {
    return new RunError('provider_auth', 'The model provider rejected the API key. Check server configuration.', false);
  }
  if (status === 429) {
    return new RunError('rate_limited', 'The model provider is rate limiting requests. Try again shortly.', true);
  }
  if (status >= 500) {
    return new RunError('provider_unavailable', 'The model provider is temporarily unavailable.', true);
  }
  console.error(`[provider] ${status}: ${detail}`);
  return new RunError('provider_rejected', `The model provider rejected the request (${status}).`, false);
}

/** Parses an OpenAI-style SSE body into content deltas. Exported for tests. */
export async function* parseChatCompletionStream(body: ReadableStream<Uint8Array>): AsyncIterable<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, newline).replace(/\r$/, '');
        buffer = buffer.slice(newline + 1);
        const delta = parseLine(line);
        if (delta === DONE) return;
        if (delta) yield delta;
      }
    }
    const tail = parseLine(buffer.trim());
    if (tail && tail !== DONE) yield tail;
  } finally {
    reader.cancel().catch(() => {});
  }
}

const DONE = Symbol('done');

function parseLine(line: string): string | typeof DONE | '' {
  if (!line.startsWith('data:')) return '';
  const data = line.slice(5).trim();
  if (data === '[DONE]') return DONE;
  try {
    const json = JSON.parse(data);
    return json.choices?.[0]?.delta?.content ?? '';
  } catch {
    return '';
  }
}
