import { readFileSync, writeFileSync, mkdirSync, statSync } from 'fs';
import { resolve, basename } from 'path';
import { createChildLogger } from '../shared/logger.js';
import { getEnv, getEnvOptional } from '../shared/config.js';
import type { VideoAdapter, VideoResult, VideoBatchResult, AvatarConfig } from './types.js';
import type { TtsResult } from '../tts-adapter/types.js';
import type { HostId } from '../shared/types.js';

const log = createChildLogger('heygen-video');

interface VideoStatus {
  status: 'pending' | 'processing' | 'completed' | 'failed';
  video_url?: string;
  duration?: number;
  error?: string;
}

export function createHeygenVideoAdapter(): VideoAdapter {
  const apiKey = getEnv('HEYGEN_API_KEY');
  const baseUrl = 'https://api.heygen.com';
  const pollIntervalMs = parseInt(getEnvOptional('HEYGEN_POLL_INTERVAL_MS') || '5000', 10);
  const pollTimeoutMs = parseInt(getEnvOptional('HEYGEN_POLL_TIMEOUT_MS') || '300000', 10);
  const videoWidth = parseInt(getEnvOptional('HEYGEN_VIDEO_WIDTH') || '720', 10);
  const videoHeight = parseInt(getEnvOptional('HEYGEN_VIDEO_HEIGHT') || '720', 10);
  const bgColor = getEnvOptional('HEYGEN_BACKGROUND_COLOR') || '#00FF00';
  const avatarStyle = getEnvOptional('HEYGEN_AVATAR_STYLE') || 'normal';

  const avatarConfigs: Record<HostId, AvatarConfig> = {
    HOST_A: {
      hostId: 'HOST_A',
      avatarId: getEnv('HEYGEN_AVATAR_ID_HOST_A'),
      avatarStyle,
    },
    HOST_B: {
      hostId: 'HOST_B',
      avatarId: getEnv('HEYGEN_AVATAR_ID_HOST_B'),
      avatarStyle,
    },
  };

  const headers = {
    'X-Api-Key': apiKey,
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };

  async function uploadAudio(audioFilePath: string): Promise<string> {
    const audioBuffer = readFileSync(audioFilePath);
    const filename = basename(audioFilePath);

    const formData = new FormData();
    const blob = new Blob([audioBuffer], { type: 'audio/mpeg' });
    formData.append('file', blob, filename);

    log.debug({ filename }, 'Upload audio su HeyGen...');

    const response = await fetch(`${baseUrl}/v1/asset`, {
      method: 'POST',
      headers: { 'X-Api-Key': apiKey },
      body: formData,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HeyGen upload error ${response.status}: ${errorText}`);
    }

    const data = await response.json() as {
      data: { asset_id?: string; url?: string; id?: string };
      error: string | null;
    };

    if (data.error) {
      throw new Error(`HeyGen upload error: ${data.error}`);
    }

    const assetId = data.data.asset_id || data.data.id || '';
    log.info({ assetId, filename }, `Audio caricato su HeyGen: ${assetId}`);
    return assetId;
  }

  async function createVideo(avatarConfig: AvatarConfig, audioAssetId: string): Promise<string> {
    const payload = {
      video_inputs: [
        {
          character: {
            type: 'avatar',
            avatar_id: avatarConfig.avatarId,
            avatar_style: avatarConfig.avatarStyle,
          },
          voice: {
            type: 'audio',
            audio_asset_id: audioAssetId,
          },
          background: {
            type: 'color',
            value: bgColor,
          },
        },
      ],
      dimension: {
        width: videoWidth,
        height: videoHeight,
      },
    };

    log.info({ avatarId: avatarConfig.avatarId, audioAssetId }, 'Creazione video HeyGen...');

    const response = await fetch(`${baseUrl}/v2/video/generate`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HeyGen create video error ${response.status}: ${errorText}`);
    }

    const data = await response.json() as {
      data: { video_id: string };
      error: string | null;
    };

    if (data.error) {
      throw new Error(`HeyGen create video error: ${data.error}`);
    }

    log.info({ videoId: data.data.video_id }, `Video creazione avviata: ${data.data.video_id}`);
    return data.data.video_id;
  }

  async function pollVideoStatus(videoId: string): Promise<VideoStatus> {
    const startTime = Date.now();

    while (Date.now() - startTime < pollTimeoutMs) {
      const response = await fetch(`${baseUrl}/v1/video_status.get?video_id=${videoId}`, {
        headers: {
          'X-Api-Key': apiKey,
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HeyGen status error ${response.status}: ${errorText}`);
      }

      const data = await response.json() as {
        data: VideoStatus;
        error: string | null;
      };

      const status = data.data.status;
      const elapsedSec = Math.round((Date.now() - startTime) / 1000);

      log.debug({ videoId, status, elapsedSec }, `Stato video: ${status} (${elapsedSec}s)`);

      if (status === 'completed') {
        return data.data;
      }

      if (status === 'failed') {
        throw new Error(`HeyGen video generation failed: ${data.data.error || 'unknown error'}`);
      }

      await new Promise(r => setTimeout(r, pollIntervalMs));
    }

    throw new Error(`HeyGen video generation timeout after ${pollTimeoutMs / 1000}s`);
  }

  async function downloadVideo(videoUrl: string, outputPath: string): Promise<number> {
    log.debug({ outputPath }, 'Download video...');

    const response = await fetch(videoUrl);

    if (!response.ok) {
      throw new Error(`Download error ${response.status}`);
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    writeFileSync(outputPath, buffer);

    const fileSize = statSync(outputPath).size;
    log.info(
      { outputPath: basename(outputPath), sizeKB: Math.round(fileSize / 1024) },
      `Video scaricato: ${Math.round(fileSize / 1024)}KB`,
    );
    return fileSize;
  }

  async function generateVideo(ttsResult: TtsResult, segmentId: string, index: number): Promise<VideoResult> {
    const startTime = Date.now();
    const avatarConfig = avatarConfigs[ttsResult.utterance.hostId];

    const outputDir = resolve(process.cwd(), 'output', 'video');
    mkdirSync(outputDir, { recursive: true });

    const segIdShort = segmentId.slice(0, 8);
    const paddedIndex = String(index).padStart(3, '0');
    const filename = `${segIdShort}_${paddedIndex}_${ttsResult.utterance.hostId}.mp4`;
    const filePath = resolve(outputDir, filename);

    log.info(
      { hostId: ttsResult.utterance.hostId, text: ttsResult.utterance.text.slice(0, 50), avatarId: avatarConfig.avatarId },
      `Generazione video per ${ttsResult.utterance.hostId}...`,
    );

    // Step 1: Upload audio
    const audioAssetId = await uploadAudio(ttsResult.audioFilePath);

    // Step 2: Create video
    const videoId = await createVideo(avatarConfig, audioAssetId);

    // Step 3: Poll until completed
    const videoStatus = await pollVideoStatus(videoId);

    // Step 4: Download video
    if (!videoStatus.video_url) {
      throw new Error('Video URL non disponibile dopo completamento');
    }
    const fileSizeBytes = await downloadVideo(videoStatus.video_url, filePath);

    const generationTimeSec = (Date.now() - startTime) / 1000;
    const durationSec = videoStatus.duration || ttsResult.durationSec;

    log.info(
      {
        hostId: ttsResult.utterance.hostId,
        file: filename,
        durationSec: Math.round(durationSec),
        fileSizeMB: Math.round(fileSizeBytes / 1024 / 1024 * 10) / 10,
        generationTimeSec: Math.round(generationTimeSec),
        heygenVideoId: videoId,
      },
      `Video generato: ${filename} (${Math.round(durationSec)}s, ${Math.round(fileSizeBytes / 1024 / 1024 * 10) / 10}MB in ${Math.round(generationTimeSec)}s)`,
    );

    return {
      ttsResult,
      videoFilePath: filePath,
      durationSec,
      fileSizeBytes,
      heygenVideoId: videoId,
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
