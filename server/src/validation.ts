import { BadRequestError } from './errors.ts';
import type { AnalyzeRequest, ChatMessage, GenerateRequest, Priority } from './types.ts';

const MAX_BRIEFING = 10_000;
const MAX_PRIORITIES = 10;
const MAX_MESSAGES = 40;
const MAX_MESSAGE_LENGTH = 20_000;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function str(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new BadRequestError(`"${field}" must be a non-empty string`);
  }
  if (value.length > max) throw new BadRequestError(`"${field}" is too long (max ${max})`);
  return value;
}

export function parseAnalyzeRequest(body: unknown): AnalyzeRequest {
  if (!isObject(body)) throw new BadRequestError('Body must be a JSON object');
  return {
    runId: str(body.runId, 'runId', 100),
    briefing: str(body.briefing, 'briefing', MAX_BRIEFING),
  };
}

export function parseGenerateRequest(body: unknown): GenerateRequest {
  if (!isObject(body)) throw new BadRequestError('Body must be a JSON object');

  if (!Array.isArray(body.priorities) || body.priorities.length === 0) {
    throw new BadRequestError('"priorities" must be a non-empty array');
  }
  if (body.priorities.length > MAX_PRIORITIES) {
    throw new BadRequestError(`"priorities" has too many items (max ${MAX_PRIORITIES})`);
  }
  const priorities: Priority[] = body.priorities.map((p, i) => {
    if (!isObject(p)) throw new BadRequestError(`"priorities[${i}]" must be an object`);
    return { id: str(p.id, `priorities[${i}].id`, 100), text: str(p.text, `priorities[${i}].text`, 500) };
  });

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    throw new BadRequestError('"messages" must be a non-empty array');
  }
  if (body.messages.length > MAX_MESSAGES) {
    throw new BadRequestError(`"messages" has too many items (max ${MAX_MESSAGES})`);
  }
  const messages: ChatMessage[] = body.messages.map((m, i) => {
    if (!isObject(m)) throw new BadRequestError(`"messages[${i}]" must be an object`);
    if (m.role !== 'user' && m.role !== 'assistant') {
      throw new BadRequestError(`"messages[${i}].role" must be "user" or "assistant"`);
    }
    return { role: m.role, content: str(m.content, `messages[${i}].content`, MAX_MESSAGE_LENGTH) };
  });
  if (messages[messages.length - 1].role !== 'user') {
    throw new BadRequestError('The last message must come from the user');
  }

  return {
    runId: str(body.runId, 'runId', 100),
    briefing: str(body.briefing, 'briefing', MAX_BRIEFING),
    priorities,
    messages,
  };
}
