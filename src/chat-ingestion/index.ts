import { createChildLogger } from '../shared/logger.js';
import { getEnv } from '../shared/config.js';
import { createMockChatSource } from './mock-chat-source.js';
import { createYouTubeChatSource } from './youtube-chat-source.js';
import type { ChatSource } from './types.js';

export type { ChatSource, ChatMessage, ChatPlatform } from './types.js';
export { createMockChatSource } from './mock-chat-source.js';
export { createYouTubeChatSource } from './youtube-chat-source.js';

const log = createChildLogger('chat-ingestion');

export function createChatSource(): ChatSource {
  const source = getEnv('CHAT_SOURCE', 'mock');

  switch (source) {
    case 'youtube':
      log.info('Uso YouTube Chat Source');
      return createYouTubeChatSource();

    case 'mock':
    default:
      log.info('Uso Mock Chat Source');
      return createMockChatSource();
  }
}
