export interface Config {
  port: number;
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

/** Reads configuration from the environment. The API key never leaves the server. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT ?? 3001),
    provider: env.LLM_PROVIDER ?? 'openai-compatible',
    baseUrl: (env.LLM_BASE_URL ?? 'https://api.groq.com/openai/v1').replace(/\/+$/, ''),
    apiKey: env.LLM_API_KEY ?? '',
    model: env.LLM_MODEL ?? 'llama-3.3-70b-versatile',
  };
}
