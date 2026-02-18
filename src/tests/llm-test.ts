import { createChildLogger } from '../shared/logger.js';
import { loadHosts, loadProduct, loadShowPhases, loadTurnPolicy, getEnv } from '../shared/config.js';
import { createLlmEngine } from '../llm-engine/index.js';
import { createMockLlmEngine } from '../llm-engine/mock-engine.js';
import type { Segment, LlmContext, QuestionCandidate, ShowState } from '../shared/types.js';
import { randomUUID } from 'crypto';

const log = createChildLogger('llm-test');

// Carica config
const hosts = loadHosts();
const product = loadProduct();
const phases = loadShowPhases();
const turnPolicy = loadTurnPolicy();

// Domande mock per la fase QNA
const mockQuestions: QuestionCandidate[] = [
  {
    id: randomUUID(),
    fromMessageId: randomUUID(),
    username: 'Marco_B',
    text: 'Quanto costa al mese?',
    relevanceScore: 0.8,
    noveltyScore: 1.0,
    utilityScore: 0.8,
    combinedScore: 0.85,
    createdAt: Date.now(),
    alreadyAnswered: false,
  },
  {
    id: randomUUID(),
    fromMessageId: randomUUID(),
    username: 'AnnaRossi',
    text: 'Ma toglie anche il calcare?',
    relevanceScore: 0.7,
    noveltyScore: 0.9,
    utilityScore: 0.7,
    combinedScore: 0.77,
    createdAt: Date.now(),
    alreadyAnswered: false,
  },
  {
    id: randomUUID(),
    fromMessageId: randomUUID(),
    username: 'GiuseppeNapoli',
    text: 'Posso metterlo in ufficio senza allaccio?',
    relevanceScore: 0.9,
    noveltyScore: 1.0,
    utilityScore: 0.9,
    combinedScore: 0.93,
    createdAt: Date.now(),
    alreadyAnswered: false,
  },
];

// Contesto LLM
const showState: ShowState = {
  currentPhase: 'INTRO',
  phaseStartedAt: Date.now(),
  cycleCount: 0,
  hosts,
  phaseConfigs: phases,
};

const context: LlmContext = {
  hosts,
  product,
  showState,
  offerState: {
    isActive: true,
    expiresAt: Date.now() + 600_000,
    remainingSlots: 15,
    ctaUrl: product.ctaUrl,
    ctaText: product.ctaText,
  },
  turnPolicy,
  pastQuestions: [],
};

// Segmenti di test per ogni fase
const testSegments: Segment[] = [
  { id: randomUUID(), type: 'SCRIPT', phase: 'INTRO', assignedTo: 'BOTH', payload: {} },
  { id: randomUUID(), type: 'SCRIPT', phase: 'PITCH', assignedTo: 'BOTH', payload: {} },
  { id: randomUUID(), type: 'SCRIPT', phase: 'DEMO', assignedTo: 'HOST_B', payload: {} },
  { id: randomUUID(), type: 'SCRIPT', phase: 'QNA', assignedTo: 'BOTH', payload: { questions: mockQuestions } },
  { id: randomUUID(), type: 'SCRIPT', phase: 'OFFER', assignedTo: 'BOTH', payload: {} },
  { id: randomUUID(), type: 'SCRIPT', phase: 'CLOSE', assignedTo: 'HOST_A', payload: {} },
];

async function testEngine(engineName: string, engine: ReturnType<typeof createLlmEngine>) {
  log.info('');
  log.info(`========================================`);
  log.info(`TEST: ${engineName}`);
  log.info(`========================================`);
  log.info('');

  for (const segment of testSegments) {
    log.info(`--- Fase: ${segment.phase} ---`);

    try {
      const utterances = await engine.generateScript(segment, context);

      if (utterances.length === 0) {
        log.warn({ phase: segment.phase }, 'Nessuna utterance generata');
        continue;
      }

      // Stampa il dialogo formattato
      for (const u of utterances) {
        const hostName = u.hostId === 'HOST_A' ? hosts[0].name : hosts[1].name;
        const duration = u.estimatedDurationSec ? ` (${u.estimatedDurationSec}s)` : '';
        log.info(`  [${hostName}]${duration}: ${u.text}`);
      }

      const totalDuration = utterances.reduce((s, u) => s + (u.estimatedDurationSec || 0), 0);
      log.info(`  → ${utterances.length} battute, durata stimata: ${totalDuration}s`);
    } catch (error) {
      log.error({ phase: segment.phase, error: (error as Error).message }, 'Errore generazione');
    }

    log.info('');
  }
}

async function main() {
  log.info('=== Test LLM Engine ===');
  log.info('');

  // Test 1: Mock engine (sempre)
  const mockEngine = createMockLlmEngine();
  await testEngine('Mock Engine', mockEngine);

  // Test 2: Engine reale (solo se configurato)
  const provider = getEnv('LLM_PROVIDER', 'mock');
  if (provider === 'openrouter') {
    log.info('');
    log.info('OpenRouter configurato — testo con API reale...');
    log.info('(questo costerà qualche centesimo di crediti OpenRouter)');
    log.info('');

    const realEngine = createLlmEngine();
    await testEngine('OpenRouter Engine', realEngine);
  } else {
    log.info('');
    log.info('Per testare con OpenRouter, imposta LLM_PROVIDER=openrouter nel .env');
    log.info('e assicurati che LLM_API_KEY contenga la tua API key.');
  }

  log.info('');
  log.info('=== Test completati ===');
}

main().catch(console.error);
