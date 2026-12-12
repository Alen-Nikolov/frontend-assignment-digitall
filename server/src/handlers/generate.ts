import { RunError } from '../errors.ts';
import type { RunStream } from '../http/sse.ts';
import { buildSystemPrompt } from '../prompt.ts';
import type { LlmProvider } from '../providers/types.ts';
import type { GenerateRequest } from '../types.ts';

export async function runGenerate(request: GenerateRequest, run: RunStream, provider: LlmProvider): Promise<void> {
  const system = buildSystemPrompt(request.briefing, request.priorities);
  let produced = false;

  for await (const text of provider.stream({ system, messages: request.messages }, run.signal)) {
    if (!text) continue;
    if (text.trim()) produced = true;
    run.send({ type: 'response.delta', payload: { text } });
  }

  if (run.signal.aborted) return;
  // Contract: a successful generation must contain non-empty text.
  if (!produced) throw new RunError('empty_response', 'The model returned an empty response.', true);
  run.complete();
}
