import { createStreamOutput } from './stream-output.js';
import type { StreamOutput, StreamConfig } from './types.js';

export type { StreamOutput, StreamConfig, StreamState, StreamStatus } from './types.js';

export function createStream(): StreamOutput {
  const config: StreamConfig = {
    mode: (process.env.STREAM_OUTPUT || 'file') as 'file' | 'rtmp',
    rtmpUrl: process.env.STREAM_RTMP_URL || 'rtmp://a.rtmp.youtube.com/live2',
    streamKey: process.env.STREAM_KEY || '',
    outputFile: process.env.STREAM_OUTPUT_FILE || 'output/stream/live.flv',
    videoBitrate: process.env.STREAM_VIDEO_BITRATE || '2500k',
    audioBitrate: process.env.STREAM_AUDIO_BITRATE || '128k',
    fps: parseInt(process.env.STREAM_FPS || '30', 10),
    resolution: process.env.STREAM_RESOLUTION || '1280x720',
    preset: process.env.STREAM_PRESET || 'veryfast',
    standbyDurationSec: parseInt(process.env.STREAM_STANDBY_DURATION_SEC || '10', 10),
  };

  // Validazione per mode RTMP
  if (config.mode === 'rtmp' && !config.streamKey) {
    throw new Error('STREAM_KEY è obbligatoria per mode=rtmp. Copiala da YouTube Studio.');
  }

  return createStreamOutput(config);
}
