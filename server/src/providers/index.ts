import type { Config } from '../config.ts';
import { MockProvider } from './mock.ts';
import { OpenAiCompatibleProvider } from './openai-compatible.ts';
import type { LlmProvider } from './types.ts';

/** The only place that knows which concrete provider is used. Add `azure-openai` here later. */
export function createProvider(config: Config): LlmProvider {
  switch (config.provider) {
    case 'mock':
      return new MockProvider();
    case 'openai-compatible':
      return new OpenAiCompatibleProvider({
        baseUrl: config.baseUrl,
        apiKey: config.apiKey,
        model: config.model,
      });
    default:
      throw new Error(`Unknown LLM_PROVIDER "${config.provider}"`);
  }
}
