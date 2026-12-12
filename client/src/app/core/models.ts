export interface Priority {
  id: string;
  text: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** Wire contract: see the assignment's API section. */
export type RunEvent =
  | { type: 'step.started'; payload: { stepId: string; label: string } }
  | { type: 'step.completed'; payload: { stepId: string; summary: string } }
  | { type: 'priorities.proposed'; payload: { priorities: Priority[] } }
  | { type: 'response.delta'; payload: { text: string } }
  | { type: 'run.completed'; payload: Record<string, never> }
  | { type: 'run.failed'; payload: RunFailure };

export type RunEnvelope = RunEvent & { runId: string; seq: number };

export interface RunFailure {
  code: string;
  message: string;
  retryable: boolean;
}

export interface AnalyzeRequest {
  runId: string;
  briefing: string;
}

export interface GenerateRequest {
  runId: string;
  briefing: string;
  priorities: Priority[];
  messages: ChatMessage[];
}

/** How a run ended, as seen by the UI. */
export type RunOutcome =
  | { status: 'completed' }
  | { status: 'failed'; error: RunFailure }
  /** Connection closed without run.completed / run.failed, and the user didn't stop it. */
  | { status: 'interrupted' }
  | { status: 'aborted' };
