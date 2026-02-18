import { writeFileSync, mkdirSync, statSync } from 'fs';
import { resolve } from 'path';
import { createChildLogger } from '../shared/logger.js';
import type { VideoAdapter, VideoResult, VideoBatchResult, AvatarConfig } from './types.js';
import type { TtsResult } from '../tts-adapter/types.js';
import type { HostId } from '../shared/types.js';

const log = createChildLogger('mock-video');

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

function generateMockVideoFile(filePath: string, durationSec: number, hostId: HostId, text: string): number {
  const header = Buffer.from(`MOCK_VIDEO|${hostId}|${durationSec}s|${text.slice(0, 100)}\n`);
  const padding = Buffer.alloc(1024);
  const content = Buffer.concat([header, padding]);
  writeFileSync(filePath, content);
  return content.length;
}

export function createMockVideoAdapter(): VideoAdapter {
  const avatarConfigs: Record<HostId, AvatarConfig> = {
    HOST_A: { hostId: 'HOST_A', avatarId: 'mock-avatar-male', avatarStyle: 'normal' },
    HOST_B: { hostId: 'HOST_B', avatarId: 'mock-avatar-female', avatarStyle: 'normal' },
  };

  async function generateVideo(ttsResult: TtsResult, segmentId: string, index: number): Promise<VideoResult> {
    const outputDir = resolve(process.cwd(), 'output', 'video');
    mkdirSync(outputDir, { recursive: true });

    const segIdShort = segmentId.slice(0, 8);
    const paddedIndex = String(index).padStart(3, '0');
    const filename = `${segIdShort}_${paddedIndex}_${ttsResult.utterance.hostId}.mp4`;
    const filePath = resolve(outputDir, filename);

    const durationSec = ttsResult.durationSec;

    // Simula tempo di processing
    await sleep(500);

    const fileSizeBytes = generateMockVideoFile(filePath, durationSec, ttsResult.utterance.hostId, ttsResult.utterance.text);

    log.info(
      { hostId: ttsResult.utterance.hostId, duration: Math.round(durationSec), file: filename },
      `Video generato: ${filename}`,
    );

    return {
      ttsResult,
      videoFilePath: filePath,
      durationSec,
      fileSizeBytes,
      generatedAt: Date.now(),
    };
  }

  async function generateBatch(ttsResults: TtsResult[], segmentId: string): Promise<VideoBatchResult> {
    const startTime = Date.now();
    const results: VideoResult[] = [];

    log.info(
      { segmentId: segmentId.slice(0, 8), count: ttsResults.length },
      `Inizio batch video: ${ttsResults.length} clip`,
    );

    for (let i = 0; i < ttsResults.length; i++) {
      log.info(`[${i + 1}/${ttsResults.length}] Generazione clip...`);
      const result = await generateVideo(ttsResults[i], segmentId, i + 1);
      results.push(result);
    }

    const generationTimeSec = (Date.now() - startTime) / 1000;
    const totalDurationSec = results.reduce((sum, r) => sum + r.durationSec, 0);

    log.info(
      {
        segmentId: segmentId.slice(0, 8),
        count: results.length,
        totalDurationSec: Math.round(totalDurationSec),
        generationTimeSec: Math.round(generationTimeSec),
      },
      `Batch completato: ${results.length} video, ${Math.round(totalDurationSec)}s di video in ${Math.round(generationTimeSec)}s`,
    );

    return { segmentId, results, totalDurationSec, generationTimeSec };
  }

  function getAvatarConfig(hostId: HostId): AvatarConfig {
    return avatarConfigs[hostId];
  }

  return { generateVideo, generateBatch, getAvatarConfig };
}
