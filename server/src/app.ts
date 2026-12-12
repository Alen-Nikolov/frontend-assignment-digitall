import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { BadRequestError, RunError } from './errors.ts';
import { runAnalyze, type AnalyzeOptions } from './handlers/analyze.ts';
import { runGenerate } from './handlers/generate.ts';
import { readJsonBody } from './http/body.ts';
import { RunStream } from './http/sse.ts';
import type { LlmProvider } from './providers/types.ts';
import { parseAnalyzeRequest, parseGenerateRequest } from './validation.ts';

export interface AppDeps {
  provider: LlmProvider;
  analyze?: AnalyzeOptions;
}

export function createApp({ provider, analyze }: AppDeps): Server {
  return createServer((req, res) => {
    handle(req, res, { provider, analyze }).catch((err) => {
      console.error('[server] unhandled', err);
      if (!res.headersSent) sendJson(res, 500, { error: 'Internal server error' });
      else res.end();
    });
  });
}

async function handle(req: IncomingMessage, res: ServerResponse, deps: AppDeps): Promise<void> {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');

  if (req.method === 'GET' && pathname === '/api/health') return sendJson(res, 200, { ok: true });

  const route = pathname === '/api/analyze' ? 'analyze' : pathname === '/api/generate' ? 'generate' : null;
  if (!route) return sendJson(res, 404, { error: 'Not found' });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  // Validate *before* opening the stream so bad input gets a plain 400.
  let parsed;
  try {
    const body = await readJsonBody(req);
    parsed = route === 'analyze' ? parseAnalyzeRequest(body) : parseGenerateRequest(body);
  } catch (err) {
    if (err instanceof BadRequestError) return sendJson(res, 400, { error: err.message });
    throw err;
  }

  const run = new RunStream(res, parsed.runId);
  try {
    if (route === 'analyze') await runAnalyze(parsed as never, run, deps.analyze);
    else await runGenerate(parsed as never, run, deps.provider);
  } catch (err) {
    if (run.signal.aborted) return; // client left; nobody to tell
    if (err instanceof RunError) return run.fail(err.code, err.message, err.retryable);
    console.error('[run] failed', err);
    run.fail('internal_error', 'Something went wrong while processing the request.', true);
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}
