export interface Priority {
  id: string;
  text: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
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

/** Event contract shared with the client (see README). */
export type RunEvent =
  | { type: 'step.started'; payload: { stepId: string; label: string } }
  | { type: 'step.completed'; payload: { stepId: string; summary: string } }
  | { type: 'priorities.proposed'; payload: { priorities: Priority[] } }
  | { type: 'response.delta'; payload: { text: string } }
  | { type: 'run.completed'; payload: Record<string, never> }
  | { type: 'run.failed'; payload: { code: string; message: string; retryable: boolean } };
