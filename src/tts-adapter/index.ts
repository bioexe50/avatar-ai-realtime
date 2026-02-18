import { createChildLogger } from '../shared/logger.js';
import { getEnv } from '../shared/config.js';
import { createMockTtsAdapter } from './mock-tts.js';
import { createElevenLabsTtsAdapter } from './elevenlabs-tts.js';
import type { TtsAdapter } from './types.js';

const log = createChildLogger('tts-adapter');

export function createTtsAdapter(): TtsAdapter {
  const provider = getEnv('TTS_PROVIDER', 'mock');

  switch (provider) {
    case 'elevenlabs':
      log.info('Uso ElevenLabs TTS Adapter');
      return createElevenLabsTtsAdapter();

    case 'mock':
    default:
      log.info('Uso Mock TTS Adapter');
      return createMockTtsAdapter();
  }
}

export { createMockTtsAdapter } from './mock-tts.js';
export { createElevenLabsTtsAdapter } from './elevenlabs-tts.js';
export type { TtsAdapter, TtsResult, TtsBatchResult, VoiceConfig } from './types.js';
