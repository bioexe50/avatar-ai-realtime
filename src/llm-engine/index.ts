import { createChildLogger } from '../shared/logger.js';
import { getEnv } from '../shared/config.js';
import { createMockLlmEngine } from './mock-engine.js';
import { createOpenRouterLlmEngine } from './openrouter-engine.js';
import type { LlmEngine } from './types.js';

const log = createChildLogger('llm-engine');

export function createLlmEngine(): LlmEngine {
  const provider = getEnv('LLM_PROVIDER', 'mock');

  switch (provider) {
    case 'openrouter':
      log.info('Uso OpenRouter LLM Engine');
      return createOpenRouterLlmEngine();

    case 'mock':
    default:
      log.info('Uso Mock LLM Engine');
      return createMockLlmEngine();
  }
}

// Esporta anche i singoli engine per uso diretto
export { createMockLlmEngine } from './mock-engine.js';
export { createOpenRouterLlmEngine } from './openrouter-engine.js';
