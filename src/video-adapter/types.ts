import type { HostId } from '../shared/types.js';
import type { TtsResult } from '../tts-adapter/types.js';

/** Risultato della generazione video per una singola utterance */
export interface VideoResult {
  ttsResult: TtsResult;
  videoFilePath: string;
  durationSec: number;
  fileSizeBytes: number;
  heygenVideoId?: string;
  generatedAt: number;
}

/** Risultato batch per un intero segmento */
export interface VideoBatchResult {
  segmentId: string;
  results: VideoResult[];
  totalDurationSec: number;
  generationTimeSec: number;
}

/** Configurazione avatar per un singolo host */
export interface AvatarConfig {
  hostId: HostId;
  avatarId: string;
  avatarStyle: string;
}

/** Interfaccia dell'adapter video */
export interface VideoAdapter {
  generateVideo(ttsResult: TtsResult, segmentId: string, index: number): Promise<VideoResult>;
  generateBatch(ttsResults: TtsResult[], segmentId: string): Promise<VideoBatchResult>;
  getAvatarConfig(hostId: HostId): AvatarConfig;
}
