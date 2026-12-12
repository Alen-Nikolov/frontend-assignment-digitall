import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { createProvider } from './providers/index.ts';

const config = loadConfig();
if (config.provider !== 'mock' && !config.apiKey && !config.baseUrl.includes('localhost')) {
  console.warn('[config] LLM_API_KEY is not set. Generation will fail; set it in .env or use LLM_PROVIDER=mock.');
}

const server = createApp({ provider: createProvider(config) });
server.listen(config.port, () => {
  console.log(`[server] listening on http://localhost:${config.port} (provider: ${config.provider}, model: ${config.model})`);
});
