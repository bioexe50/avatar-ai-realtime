import type { ChatMessage, ChatPlatform } from '../shared/types.js';

export type { ChatMessage, ChatPlatform };

export interface ChatSource {
  start(): void;
  stop(): void;
  onMessage(callback: (message: ChatMessage) => void): void;
}
