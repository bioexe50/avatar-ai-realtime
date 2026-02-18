import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { writeFileSync, mkdirSync, statSync } from 'fs';
import { resolve } from 'path';
import { createChildLogger } from '../shared/logger.js';
import { getEnv, getEnvOptional } from '../shared/config.js';
import type { TtsAdapter, TtsResult, TtsBatchResult, VoiceConfig } from './types.js';
import type { Utterance, HostId } from '../shared/types.js';

const log = createChildLogger('elevenlabs-tts');

function estimateDurationFromFileSize(bytes: number, format: string): number {
  const parts = format.split('_');
  const bitrateKbps = parseInt(parts[2] || '128', 10);
  const bytesPerSec = (bitrateKbps * 1000) / 8;
  return bytes / bytesPerSec;
}

export function createElevenLabsTtsAdapter(): TtsAdapter {
  const client = new ElevenLabsClient({
    apiKey: getEnv('ELEVENLABS_API_KEY'),
  });

  const modelId = getEnv('ELEVENLABS_MODEL_ID', 'eleven_turbo_v2_5');
  const outputFormat = getEnv('ELEVENLABS_OUTPUT_FORMAT', 'mp3_44100_128');
  const stability = parseFloat(getEnvOptional('ELEVENLABS_STABILITY') || '0.5');
  const similarityBoost = parseFloat(getEnvOptional('ELEVENLABS_SIMILARITY_BOOST') || '0.75');
  const style = parseFloat(getEnvOptional('ELEVENLABS_STYLE') || '0.4');

  const voiceConfigs: Record<HostId, VoiceConfig> = {
    HOST_A: {
      hostId: 'HOST_A',
      voiceId: getEnv('ELEVENLABS_VOICE_ID_HOST_A'),
      stability,
      similarityBoost,
      style,
    },
    HOST_B: {
      hostId: 'HOST_B',
      voiceId: getEnv('ELEVENLABS_VOICE_ID_HOST_B'),
      stability,
      similarityBoost,
      style,
    },
  };

  log.info(
    { model: modelId, format: outputFormat, voiceA: voiceConfigs.HOST_A.voiceId, voiceB: voiceConfigs.HOST_B.voiceId },
    'ElevenLabs TTS inizializzato'
  );

  const outputDir = resolve(process.cwd(), 'output', 'audio');
  mkdirSync(outputDir, { recursive: true });

  async function generateSpeech(utterance: Utterance, segmentId: string, index: number): Promise<TtsResult> {
    const voiceConfig = voiceConfigs[utterance.hostId];
    const startTime = Date.now();

    const segIdShort = segmentId.slice(0, 8);
    const paddedIndex = String(index).padStart(3, '0');
    const ext = outputFormat.startsWith('mp3') ? 'mp3' : 'wav';
    const filename = `${segIdShort}_${paddedIndex}_${utterance.hostId}.${ext}`;
    const filePath = resolve(outputDir, filename);

    log.info(
      { hostId: utterance.hostId, text: utterance.text.slice(0, 50), voiceId: voiceConfig.voiceId },
      `Generazione audio per ${utterance.hostId}...`
    );

    const audioStream = await client.textToSpeech.convert(voiceConfig.voiceId, {
      text: utterance.text,
      modelId,
      languageCode: 'it',
      voiceSettings: {
        stability: voiceConfig.stability,
        similarityBoost: voiceConfig.similarityBoost,
        style: voiceConfig.style,
      },
    });

    // Raccogli i chunk dello stream in un Buffer
    const chunks: Uint8Array[] = [];
    for await (const chunk of audioStream) {
      chunks.push(chunk);
    }
    const audioBuffer = Buffer.concat(chunks);

    writeFileSync(filePath, audioBuffer);

    const fileSizeBytes = statSync(filePath).size;
    const durationSec = estimateDurationFromFileSize(fileSizeBytes, outputFormat);

    const generationTime = (Date.now() - startTime) / 1000;

    log.info(
      {
        hostId: utterance.hostId,
        file: filename,
        durationSec: Math.round(durationSec * 10) / 10,
        fileSizeKB: Math.round(fileSizeBytes / 1024),
        generationTimeSec: Math.round(generationTime * 10) / 10,
      },
      `Audio generato: ${filename} (${Math.round(durationSec)}s, ${Math.round(fileSizeBytes / 1024)}KB in ${(generationTime).toFixed(1)}s)`
    );

    return {
      utterance,
      audioFilePath: filePath,
      durationSec,
      fileSizeBytes,
      generatedAt: Date.now(),
    };
  }

  async function generateBatch(utterances: Utterance[], segmentId: string): Promise<TtsBatchResult> {
    const startTime = Date.now();
    const results: TtsResult[] = [];

    log.info(
      { segmentId: segmentId.slice(0, 8), utteranceCount: utterances.length },
      `Inizio batch TTS: ${utterances.length} utterance`
    );

    for (let i = 0; i < utterances.length; i++) {
      const result = await generateSpeech(utterances[i], segmentId, i + 1);
      results.push(result);
    }

    const generationTimeSec = (Date.now() - startTime) / 1000;
    const totalDurationSec = results.reduce((sum, r) => sum + r.durationSec, 0);

    log.info(
      {
        segmentId: segmentId.slice(0, 8),
        utteranceCount: results.length,
        totalDurationSec: Math.round(totalDurationSec),
        generationTimeSec: Math.round(generationTimeSec * 10) / 10,
        ratio: Math.round((totalDurationSec / generationTimeSec) * 10) / 10,
      },
      `Batch completato: ${results.length} audio, ${Math.round(totalDurationSec)}s di audio in ${generationTimeSec.toFixed(1)}s (ratio: ${(totalDurationSec / generationTimeSec).toFixed(1)}x)`
    );

    return {
      segmentId,
      results,
      totalDurationSec,
      generationTimeSec,
    };
  }

  function getVoiceConfig(hostId: HostId): VoiceConfig {
    return voiceConfigs[hostId];
  }

  return { generateSpeech, generateBatch, getVoiceConfig };
}
