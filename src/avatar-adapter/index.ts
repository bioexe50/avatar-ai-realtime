import { createChildLogger } from '../shared/logger.js';
import type { AvatarAdapter, Utterance } from './types.js';

const log = createChildLogger('avatar-adapter');

// Console adapter — logga le utterance in console (funzionante, non stub)
export function createConsoleAvatarAdapter(): AvatarAdapter {
  log.info('ConsoleAvatarAdapter created');
  return {
    async speak(utterance: Utterance) {
      log.info({ hostId: utterance.hostId, text: utterance.text }, 'SPEAK');
    },
    async speakBatch(utterances: Utterance[]) {
      for (const u of utterances) {
        log.info({ hostId: u.hostId, text: u.text }, 'SPEAK');
      }
    },
  };
}
