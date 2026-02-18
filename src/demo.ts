import { createChildLogger } from './shared/logger.js';
import { loadHosts, loadProduct, loadShowPhases, loadTurnPolicy, getEnv, getEnvOptional } from './shared/config.js';
import { createMockChatSource } from './chat-ingestion/index.js';
import { createQuestionQueue, processMessage } from './question-ranker/index.js';
import { createShowDirector } from './show-director/index.js';
import { createLlmEngine } from './llm-engine/index.js';
import { createConsoleAvatarAdapter } from './avatar-adapter/index.js';
import { createOfferEngine } from './offer-engine/index.js';
import type { QueueInfo } from './show-director/transition-rules.js';
import type { LlmContext, Utterance } from './shared/types.js';

const log = createChildLogger('demo');

async function runDemo() {
  // ============================================================
  // BANNER
  // ============================================================
  console.log('');
  console.log('╔══════════════════════════════════════════════════════╗');
  console.log('║          AVATAR AI REALTIME — DEMO LIVE             ║');
  console.log('║          Televendita Multiwater in console           ║');
  console.log('╚══════════════════════════════════════════════════════╝');
  console.log('');

  // ============================================================
  // CARICA CONFIG
  // ============================================================
  const hosts = loadHosts();
  const product = loadProduct();
  const phases = loadShowPhases();
  const turnPolicy = loadTurnPolicy();

  const demoDurationSec = parseInt(getEnvOptional('DEMO_DURATION_SEC') || '180', 10);
  const tickIntervalMs = parseInt(getEnvOptional('DEMO_TICK_INTERVAL_MS') || '1000', 10);
  const timeScale = parseInt(getEnvOptional('DEMO_TIME_SCALE') || '10', 10);

  log.info({
    product: product.name,
    hosts: hosts.map(h => `${h.name} (${h.role})`).join(' + '),
    duration: `${demoDurationSec}s reali (~${Math.round(demoDurationSec * timeScale / 60)} min show)`,
    timeScale: `1s reale = ${timeScale}s show`,
    llmProvider: getEnv('LLM_PROVIDER', 'mock'),
  }, 'Configurazione demo');

  // ============================================================
  // OVERRIDE INTERVALLI CHAT PER LA DEMO (più veloce)
  // ============================================================
  const demoChatMin = getEnvOptional('DEMO_CHAT_INTERVAL_MIN_MS');
  const demoChatMax = getEnvOptional('DEMO_CHAT_INTERVAL_MAX_MS');
  if (demoChatMin) process.env.MOCK_CHAT_INTERVAL_MIN_MS = demoChatMin;
  if (demoChatMax) process.env.MOCK_CHAT_INTERVAL_MAX_MS = demoChatMax;

  // ============================================================
  // INIZIALIZZA MODULI
  // ============================================================
  const chatSource = createMockChatSource();
  const questionQueue = createQuestionQueue();
  const director = createShowDirector(hosts, phases);
  const llmEngine = createLlmEngine();
  const avatarAdapter = createConsoleAvatarAdapter();
  const offerEngine = createOfferEngine();

  // ============================================================
  // STATISTICHE
  // ============================================================
  let totalMessages = 0;
  let totalQuestions = 0;
  let totalSegments = 0;
  let totalUtterances = 0;
  let totalDurationSec = 0;
  let isGenerating = false;

  // ============================================================
  // CHAT → RANKER PIPELINE
  // ============================================================
  chatSource.onMessage((message) => {
    totalMessages++;
    const result = processMessage(message, questionQueue, product.keywords);
    if (result) {
      totalQuestions++;
    }
  });

  // ============================================================
  // HELPER: genera e stampa un segmento
  // ============================================================
  async function generateAndPrint(
    segment: { id: string; type: 'SCRIPT'; phase: string; assignedTo: string; payload: Record<string, unknown> },
    realElapsed: number,
    showElapsed: number,
  ) {
    totalSegments++;

    // Header fase
    const showMin = Math.floor(showElapsed / 60);
    const showSec = showElapsed % 60;
    const state = director.getState();
    const phaseHeader = `═══ ${segment.phase} ═══ [show: ${showMin}m${showSec}s | reale: ${realElapsed}s | ciclo: ${state.cycleCount}]`;

    console.log('');
    console.log(`╔${'═'.repeat(phaseHeader.length + 2)}╗`);
    console.log(`║ ${phaseHeader} ║`);
    console.log(`╚${'═'.repeat(phaseHeader.length + 2)}╝`);

    // Arricchisci con domande per QNA
    if (segment.phase === 'QNA') {
      const questionsForQna = questionQueue.getTopQuestions(3);
      segment.payload.questions = questionsForQna;

      if (questionsForQna.length > 0) {
        log.info(
          { count: questionsForQna.length, users: questionsForQna.map(q => q.username) },
          `Domande selezionate per QNA`,
        );
      }
    }

    // Aggiungi offerState per OFFER
    if (segment.phase === 'OFFER') {
      segment.payload.offerState = offerEngine.getState();
    }

    // Genera dialogo con LLM
    const context: LlmContext = {
      hosts,
      product,
      showState: director.getState(),
      offerState: offerEngine.getState(),
      turnPolicy,
      pastQuestions: [],
    };

    try {
      const utterances = await llmEngine.generateScript(segment as Parameters<typeof llmEngine.generateScript>[0], context);

      if (utterances.length === 0) {
        log.warn({ phase: segment.phase }, 'Nessuna utterance generata — skip');
        return;
      }

      // Stampa dialogo
      console.log('');
      for (const u of utterances) {
        const hostName = u.hostId === 'HOST_A' ? hosts[0].name : hosts[1].name;
        const roleTag = u.hostId === 'HOST_A' ? '🎤' : '🔬';
        const duration = u.estimatedDurationSec ? ` (${u.estimatedDurationSec}s)` : '';

        console.log(`  ${roleTag} ${hostName}${duration}: ${u.text}`);
        console.log('');

        totalUtterances++;
        totalDurationSec += u.estimatedDurationSec || 0;
      }

      // Invia al console adapter (per logging strutturato)
      await avatarAdapter.speakBatch(utterances);

      // Dopo QNA: marca domande come risposte
      if (segment.phase === 'QNA' && segment.payload.questions) {
        for (const q of segment.payload.questions as Array<{ id: string }>) {
          questionQueue.markAnswered(q.id);
        }
      }

      // Stampa stato coda
      const queueSize = questionQueue.size();
      if (queueSize > 0) {
        const top3 = questionQueue.getTopQuestions(3);
        log.info(
          {
            queueSize,
            top: top3.map(q => `${q.username}: "${q.text.slice(0, 30)}..." (${q.combinedScore})`),
          },
          `Coda domande: ${queueSize} in attesa`,
        );
      }
    } catch (error) {
      log.error({ error: (error as Error).message, phase: segment.phase }, 'Errore generazione dialogo');
    }
  }

  // ============================================================
  // GENERA SEGMENTO INIZIALE (INTRO)
  // ============================================================
  const introSegment = director.forceTransition('INTRO', Date.now());
  await generateAndPrint(introSegment, 0, 0);

  // ============================================================
  // SHOW LOOP (TICK)
  // ============================================================
  let simTime = Date.now();
  const startTime = Date.now();

  const showLoop = setInterval(async () => {
    simTime += tickIntervalMs * timeScale;

    const realElapsed = Math.round((Date.now() - startTime) / 1000);
    const showElapsed = Math.round((simTime - startTime) / 1000);

    // Controlla se la demo è finita
    if (realElapsed >= demoDurationSec) {
      clearInterval(showLoop);
      chatSource.stop();
      printFinalSummary(realElapsed, showElapsed);
      return;
    }

    // Skip se stiamo già generando un dialogo
    if (isGenerating) return;

    // Prepara QueueInfo per il director
    const topQuestions = questionQueue.getTopQuestions(5);
    const queueInfo: QueueInfo = {
      size: questionQueue.size(),
      topScore: topQuestions.length > 0 ? topQuestions[0].combinedScore : 0,
      aboveThreshold: topQuestions.filter(q => q.combinedScore >= 0.7).length,
    };

    // Tick del director
    const segment = director.tick(simTime, queueInfo);

    if (!segment) return;

    isGenerating = true;
    await generateAndPrint(segment, realElapsed, showElapsed);
    isGenerating = false;

  }, tickIntervalMs);

  // ============================================================
  // AVVIA LA CHAT MOCK
  // ============================================================
  chatSource.start();

  log.info('Demo avviata! La simulazione durerà ~' + demoDurationSec + ' secondi reali.');
  log.info('Premi Ctrl+C per fermare anticipatamente.\n');

  // ============================================================
  // GESTISCI INTERRUZIONE
  // ============================================================
  process.on('SIGINT', () => {
    clearInterval(showLoop);
    chatSource.stop();
    const realElapsed = Math.round((Date.now() - startTime) / 1000);
    const showElapsed = Math.round((simTime - startTime) / 1000);
    printFinalSummary(realElapsed, showElapsed);
    process.exit(0);
  });

  // ============================================================
  // RIEPILOGO FINALE
  // ============================================================
  function printFinalSummary(realElapsed: number, showElapsed: number) {
    const state = director.getState();

    console.log('');
    console.log('╔══════════════════════════════════════════════════════╗');
    console.log('║              RIEPILOGO DEMO                         ║');
    console.log('╚══════════════════════════════════════════════════════╝');
    console.log('');
    console.log(`  ⏱  Durata reale:          ${realElapsed}s`);
    console.log(`  🎬 Durata show simulata:   ${Math.round(showElapsed / 60)}m${showElapsed % 60}s`);
    console.log(`  🔄 Cicli completati:       ${state.cycleCount}`);
    console.log(`  📝 Segmenti generati:      ${totalSegments}`);
    console.log(`  💬 Battute totali:         ${totalUtterances}`);
    console.log(`  🎙  Durata audio stimata:  ${totalDurationSec}s (~${Math.round(totalDurationSec / 60)} min)`);
    console.log(`  📨 Messaggi chat ricevuti: ${totalMessages}`);
    console.log(`  ❓ Domande identificate:   ${totalQuestions}`);
    console.log(`  📊 Domande in coda:        ${questionQueue.size()}`);
    console.log(`  🏁 Fase finale:            ${state.currentPhase}`);
    console.log('');

    // Top domande rimaste in coda
    const remaining = questionQueue.getTopQuestions(5);
    if (remaining.length > 0) {
      console.log('  Top domande in coda (non ancora risposte):');
      remaining.forEach((q, i) => {
        console.log(`    ${i + 1}. [${q.combinedScore}] ${q.username}: "${q.text}"`);
      });
      console.log('');
    }

    console.log('  === Demo terminata ===');
    console.log('');
  }
}

// ============================================================
// MAIN
// ============================================================
runDemo().catch((error) => {
  console.error('Errore fatale nella demo:', error);
  process.exit(1);
});
