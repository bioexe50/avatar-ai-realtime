import { createChildLogger } from '../shared/logger.js';
import { loadHosts, loadProduct, getEnv } from '../shared/config.js';
import { createMockTtsAdapter } from '../tts-adapter/mock-tts.js';
import { createVideoAdapter } from '../video-adapter/index.js';
import { createMockVideoAdapter } from '../video-adapter/mock-video.js';
import type { Utterance } from '../shared/types.js';
import type { TtsResult } from '../tts-adapter/types.js';
import type { VideoAdapter } from '../video-adapter/types.js';
import { randomUUID } from 'crypto';

const log = createChildLogger('avatar-test');

const hosts = loadHosts();
const product = loadProduct();

const testUtterances: Utterance[] = [
  {
    hostId: 'HOST_A',
    text: `Ciao a tutti! Sono ${hosts[0].name} e oggi vi parliamo di ${product.name}.`,
    estimatedDurationSec: 5,
  },
  {
    hostId: 'HOST_B',
    text: `Buonasera! ${product.name} è il depuratore che vi cambierà la vita. Acqua pura, fredda e frizzante dal rubinetto.`,
    estimatedDurationSec: 7,
  },
  {
    hostId: 'HOST_A',
    text: `Fantastico ${hosts[1].name}! Ragazzi, scriveteci le vostre domande in chat!`,
    estimatedDurationSec: 4,
  },
];

async function generateTestAudio(): Promise<{ segmentId: string; results: TtsResult[] }> {
  log.info('Generazione audio di test con mock TTS...');
  const ttsAdapter = createMockTtsAdapter();
  const segmentId = randomUUID();
  const batchResult = await ttsAdapter.generateBatch(testUtterances, segmentId);
  log.info(`Audio generato: ${batchResult.results.length} file`);
  return { segmentId, results: batchResult.results };
}

async function testAdapter(name: string, adapter: VideoAdapter, ttsResults: TtsResult[], segmentId: string) {
  log.info('');
  log.info('========================================');
  log.info(`TEST: ${name}`);
  log.info('========================================');
  log.info('');

  // Test 1: Generazione singola
  log.info('--- Test 1: Generazione video singolo ---');
  const singleResult = await adapter.generateVideo(ttsResults[0], segmentId, 1);
  log.info(
    { file: singleResult.videoFilePath, duration: singleResult.durationSec, size: singleResult.fileSizeBytes },
    `Singolo: ${singleResult.videoFilePath}`,
  );

  // Test 2: Generazione batch
  log.info('');
  log.info('--- Test 2: Generazione batch (3 video) ---');
  const batchSegmentId = randomUUID();
  const batchResult = await adapter.generateBatch(ttsResults, batchSegmentId);

  log.info('');
  log.info('--- Riepilogo batch ---');
  for (const r of batchResult.results) {
    const hostName = r.ttsResult.utterance.hostId === 'HOST_A' ? hosts[0].name : hosts[1].name;
    log.info(
      `  [${hostName}] ${r.durationSec.toFixed(1)}s — "${r.ttsResult.utterance.text.slice(0, 50)}..." → ${r.videoFilePath.split('/').pop()}`,
    );
  }

  log.info('');
  log.info(
    {
      totalVideoSec: Math.round(batchResult.totalDurationSec),
      generationSec: Math.round(batchResult.generationTimeSec),
      files: batchResult.results.length,
    },
    `Batch completato: ${Math.round(batchResult.totalDurationSec)}s video in ${Math.round(batchResult.generationTimeSec)}s`,
  );

  // Test 3: Avatar config
  log.info('');
  log.info('--- Test 3: Avatar config ---');
  const avatarA = adapter.getAvatarConfig('HOST_A');
  const avatarB = adapter.getAvatarConfig('HOST_B');
  log.info({ hostA: avatarA, hostB: avatarB }, 'Configurazione avatar');
}

async function main() {
  log.info('=== Test Video Adapter (Avatar) ===');
  log.info('');

  // Genera audio di test
  const { segmentId, results: ttsResults } = await generateTestAudio();

  // Test 1: Mock adapter (sempre)
  const mockAdapter = createMockVideoAdapter();
  await testAdapter('Mock Video Adapter', mockAdapter, ttsResults, segmentId);

  // Test 2: Adapter reale (solo se configurato)
  const provider = getEnv('VIDEO_PROVIDER', 'mock');
  if (provider === 'heygen') {
    log.info('');
    log.info('HeyGen configurato — testo con API reale...');
    log.info('(questo consumerà crediti HeyGen API — ~3 crediti per 3 video)');
    log.info('ATTENZIONE: La generazione può richiedere 1-3 minuti per video.');
    log.info('');

    const realAdapter = createVideoAdapter();
    await testAdapter('HeyGen Video Adapter', realAdapter, ttsResults, segmentId);
  } else {
    log.info('');
    log.info('Per testare con HeyGen, imposta VIDEO_PROVIDER=heygen nel .env');
    log.info('e configura HEYGEN_API_KEY e gli AVATAR_ID per i due host.');
    log.info('Usa "pnpm run list-avatars" per vedere gli avatar disponibili.');
  }

  log.info('');
  log.info('=== Test completati ===');
  log.info('Controlla i file video generati in output/video/');
}

main().catch(console.error);
