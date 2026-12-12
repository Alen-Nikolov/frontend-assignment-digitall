import { Injectable } from '@angular/core';
import type { AnalyzeRequest, GenerateRequest, RunEnvelope, RunOutcome } from './models';
import { consumeRun } from './run-stream';

/** Thin, injectable wrapper so the store can be tested without a network. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  analyze(body: AnalyzeRequest, signal: AbortSignal, onEvent: (e: RunEnvelope) => void): Promise<RunOutcome> {
    return consumeRun({ url: '/api/analyze', body, signal, onEvent });
  }

  generate(body: GenerateRequest, signal: AbortSignal, onEvent: (e: RunEnvelope) => void): Promise<RunOutcome> {
    return consumeRun({ url: '/api/generate', body, signal, onEvent });
  }
}
