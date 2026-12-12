import { randomUUID } from 'node:crypto';
import { GENERIC_PRIORITIES, REFERENCE_NOTES } from '../data/reference-notes.ts';
import type { RunStream } from '../http/sse.ts';
import { sleep } from '../util.ts';
import type { AnalyzeRequest, Priority } from '../types.ts';

export interface AnalyzeOptions {
  /** Simulated latency per step; tests pass 0. */
  stepDelayMs?: number;
}

/** Mocked analysis: "reads" the briefing, matches it to local reference notes, proposes priorities. */
export async function runAnalyze(
  { briefing }: AnalyzeRequest,
  run: RunStream,
  { stepDelayMs = 900 }: AnalyzeOptions = {},
): Promise<void> {
  const text = briefing.toLowerCase();

  run.send({ type: 'step.started', payload: { stepId: 'analyze', label: 'Analysing briefing' } });
  await sleep(stepDelayMs, run.signal);
  const words = briefing.trim().split(/\s+/).length;
  run.send({
    type: 'step.completed',
    payload: { stepId: 'analyze', summary: `Read ${words} words and extracted the main themes` },
  });

  run.send({ type: 'step.started', payload: { stepId: 'references', label: 'Checking reference notes' } });
  await sleep(stepDelayMs, run.signal);
  const matches = REFERENCE_NOTES.filter((n) => n.keywords.some((k) => text.includes(k)));
  run.send({
    type: 'step.completed',
    payload: {
      stepId: 'references',
      summary: matches.length
        ? `Matched ${matches.length} reference note${matches.length > 1 ? 's' : ''}: ${matches.map((m) => m.topic).join(', ')}`
        : 'No matching reference notes; using general guidance',
    },
  });

  const texts = matches.length ? matches.map((m) => m.priority) : GENERIC_PRIORITIES;
  const priorities: Priority[] = texts.map((text) => ({ id: randomUUID(), text }));
  run.send({ type: 'priorities.proposed', payload: { priorities } });
  run.complete();
}
