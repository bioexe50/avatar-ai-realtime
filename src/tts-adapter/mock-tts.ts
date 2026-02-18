import { writeFileSync, mkdirSync } from 'fs';
import { resolve } from 'path';
import { createChildLogger } from '../shared/logger.js';
import type { TtsAdapter, TtsResult, TtsBatchResult, VoiceConfig } from './types.js';
import type { Utterance, HostId } from '../shared/types.js';

const log = createChildLogger('mock-tts');

function generateSilentWav(durationSec: number, sampleRate: number = 22050): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const dataSize = Math.round(durationSec * byteRate);
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);

  // fmt sub-chunk
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);           // sub-chunk size
  buffer.writeUInt16LE(1, 20);            // PCM format
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);

  // data sub-chunk
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  // I dati rimangono a zero (silenzio)

  return buffer;
}

function estimateDuration(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(2, Math.round(words / 2.5));
}

export function createMockTtsAdapter(): TtsAdapter {
  const outputDir = resolve(process.cwd(), 'output', 'audio');
  mkdirSync(outputDir, { recursive: true });

  log.info('Mock TTS Adapter inizializzato');

  async function generateSpeech(utterance: Utterance, segmentId: string, index: number): Promise<TtsResult> {
    const durationSec = estimateDuration(utterance.text);
    const segIdShort = segmentId.slice(0, 8);
    const paddedIndex = String(index).padStart(3, '0');
    const filename = `${segIdShort}_${paddedIndex}_${utterance.hostId}.wav`;
    const filePath = resolve(outputDir, filename);

    const wavBuffer = generateSilentWav(durationSec);
    writeFileSync(filePath, wavBuffer);

    const fileSizeBytes = wavBuffer.length;

    log.info(
      { hostId: utterance.hostId, duration: durationSec, file: `output/audio/${filename}` },
      `Audio generato`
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
      },
      `Batch completato: ${results.length} audio, ${Math.round(totalDurationSec)}s di audio in ${generationTimeSec.toFixed(1)}s`
    );

    return {
      segmentId,
      results,
      totalDurationSec,
      generationTimeSec,
    };
  }

  function getVoiceConfig(hostId: HostId): VoiceConfig {
    return {
      hostId,
      voiceId: `mock-voice-${hostId}`,
      stability: 0.5,
      similarityBoost: 0.75,
      style: 0.4,
    };
  }

  return { generateSpeech, generateBatch, getVoiceConfig };
}
