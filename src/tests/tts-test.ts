import { createChildLogger } from '../shared/logger.js';
import { loadHosts, loadProduct, getEnv } from '../shared/config.js';
import { createTtsAdapter } from '../tts-adapter/index.js';
import { createMockTtsAdapter } from '../tts-adapter/mock-tts.js';
import type { Utterance } from '../shared/types.js';
import { randomUUID } from 'crypto';

const log = createChildLogger('tts-test');

const hosts = loadHosts();
const product = loadProduct();

const testUtterances: Utterance[] = [
  {
    hostId: 'HOST_A',
    text: `Ciao a tutti e benvenuti! Sono ${hosts[0].name} e oggi vi parliamo di una rivoluzione per la vostra cucina.`,
    estimatedDurationSec: 6,
  },
  {
    hostId: 'HOST_B',
    text: `Buonasera! Sono ${hosts[1].name} e sono qui per spiegarvi tutto su ${product.name}, il depuratore che vi cambierà la vita.`,
    estimatedDurationSec: 7,
  },
  {
    hostId: 'HOST_A',
    text: `${hosts[1].name}, ma è vero che posso avere acqua frizzante direttamente dal rubinetto?`,
    estimatedDurationSec: 5,
  },
  {
    hostId: 'HOST_B',
    text: `Assolutamente sì! ${product.name} eroga acqua naturale, fredda e frizzante. E il bello è che non serve nessun allaccio idrico grazie alla ricarica dall'alto.`,
    estimatedDurationSec: 9,
  },
  {
    hostId: 'HOST_A',
    text: `Ragazzi, scriveteci le vostre domande in chat! Marco B ci chiede: quanto costa al mese?`,
    estimatedDurationSec: 6,
  },
  {
    hostId: 'HOST_B',
    text: `Ottima domanda Marco! La formula è semplicissima: ${product.priceLabel}. Manutenzione inclusa, nessun costo nascosto.`,
    estimatedDurationSec: 8,
  },
];

async function testAdapter(name: string, adapter: ReturnType<typeof createTtsAdapter>) {
  log.info('');
  log.info(`========================================`);
  log.info(`TEST: ${name}`);
  log.info(`========================================`);
  log.info('');

  const segmentId = randomUUID();

  // Test 1: Generazione singola
  log.info('--- Test 1: Generazione singola ---');
  const singleResult = await adapter.generateSpeech(testUtterances[0], segmentId, 1);
  log.info({
    file: singleResult.audioFilePath,
    duration: singleResult.durationSec,
    size: singleResult.fileSizeBytes,
  }, `Singolo: ${singleResult.audioFilePath}`);

  // Test 2: Generazione batch (tutte le utterance)
  log.info('');
  log.info('--- Test 2: Generazione batch (6 utterance) ---');
  const batchSegmentId = randomUUID();
  const batchResult = await adapter.generateBatch(testUtterances, batchSegmentId);

  log.info('');
  log.info('--- Riepilogo batch ---');
  for (const r of batchResult.results) {
    const hostName = r.utterance.hostId === 'HOST_A' ? hosts[0].name : hosts[1].name;
    log.info(
      `  [${hostName}] ${r.durationSec.toFixed(1)}s — "${r.utterance.text.slice(0, 60)}..." → ${r.audioFilePath.split('/').pop()}`
    );
  }

  log.info('');
  log.info({
    totalAudioSec: Math.round(batchResult.totalDurationSec),
    generationSec: Math.round(batchResult.generationTimeSec * 10) / 10,
    files: batchResult.results.length,
    ratio: Math.round((batchResult.totalDurationSec / batchResult.generationTimeSec) * 10) / 10,
  }, `Batch completato: ${Math.round(batchResult.totalDurationSec)}s audio in ${batchResult.generationTimeSec.toFixed(1)}s`);

  // Test 3: Voice config
  log.info('');
  log.info('--- Test 3: Voice config ---');
  const voiceA = adapter.getVoiceConfig('HOST_A');
  const voiceB = adapter.getVoiceConfig('HOST_B');
  log.info({ hostA: voiceA, hostB: voiceB }, 'Configurazione voci');
}

async function main() {
  log.info('=== Test TTS Adapter ===');
  log.info('');

  // Test 1: Mock adapter (sempre)
  const mockAdapter = createMockTtsAdapter();
  await testAdapter('Mock TTS Adapter', mockAdapter);

  // Test 2: Adapter reale (solo se configurato)
  const provider = getEnv('TTS_PROVIDER', 'mock');
  if (provider === 'elevenlabs') {
    log.info('');
    log.info('ElevenLabs configurato — testo con API reale...');
    log.info('(questo consumerà crediti ElevenLabs)');
    log.info('');

    const realAdapter = createTtsAdapter();
    await testAdapter('ElevenLabs TTS Adapter', realAdapter);
  } else {
    log.info('');
    log.info('Per testare con ElevenLabs, imposta TTS_PROVIDER=elevenlabs nel .env');
    log.info('e configura ELEVENLABS_API_KEY e i VOICE_ID per i due host.');
  }

  log.info('');
  log.info('=== Test completati ===');
  log.info('Controlla i file audio generati in output/audio/');
}

main().catch(console.error);
