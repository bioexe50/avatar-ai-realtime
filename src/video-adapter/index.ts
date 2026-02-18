import { createChildLogger } from '../shared/logger.js';
import { getEnv } from '../shared/config.js';
import { createMockVideoAdapter } from './mock-video.js';
import { createHeygenVideoAdapter } from './heygen-video.js';
import type { VideoAdapter } from './types.js';

const log = createChildLogger('video-adapter');

export function createVideoAdapter(): VideoAdapter {
  const provider = getEnv('VIDEO_PROVIDER', 'mock');

  switch (provider) {
    case 'heygen':
      log.info('Uso HeyGen Video Adapter');
      return createHeygenVideoAdapter();

    case 'mock':
    default:
      log.info('Uso Mock Video Adapter');
      return createMockVideoAdapter();
  }
}

export { createMockVideoAdapter } from './mock-video.js';
export { createHeygenVideoAdapter } from './heygen-video.js';
export type { VideoAdapter, VideoResult, VideoBatchResult, AvatarConfig } from './types.js';
