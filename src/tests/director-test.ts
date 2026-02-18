import { createChildLogger } from '../shared/logger.js';
import { loadHosts, loadShowPhases } from '../shared/config.js';
import { createShowDirector } from '../show-director/index.js';
import type { QueueInfo } from '../show-director/transition-rules.js';

const log = createChildLogger('director-test');

// ============================================================
// TEST 1: Transizioni solo a timer (coda vuota)
// ============================================================

log.info('');
log.info('========================================');
log.info('TEST 1: Transizioni a timer (coda vuota)');
log.info('========================================');
log.info('Simulazione accelerata — 1 secondo reale = 30 secondi show');
log.info('');

const hosts = loadHosts();
const phases = loadShowPhases();

const director1 = createShowDirector(hosts, phases);

// Simula il tempo accelerato: ogni 100ms avanziamo di 3 secondi di show
const TIME_SCALE = 30; // 1s reale = 30s show
const TICK_INTERVAL_MS = 100; // tick ogni 100ms
const SIM_ADVANCE_MS = TICK_INTERVAL_MS * TIME_SCALE; // avanza di 3000ms show per tick

const emptyQueue: QueueInfo = { size: 0, topScore: 0, aboveThreshold: 0 };

let simTime1 = Date.now();
let tickCount1 = 0;
const maxTicks1 = 300; // ~30 secondi reali, ~15 minuti show

const test1 = setInterval(() => {
  tickCount1++;
  simTime1 += SIM_ADVANCE_MS;

  const segment = director1.tick(simTime1, emptyQueue);

  if (segment) {
    const showTimeSec = Math.round((simTime1 - (simTime1 - tickCount1 * SIM_ADVANCE_MS)) / 1000);
    log.info(
      {
        showTime: `${Math.floor(showTimeSec / 60)}m${showTimeSec % 60}s`,
        phase: segment.phase,
        assignedTo: segment.assignedTo,
        segmentId: segment.id.slice(0, 8),
      },
      `[T1] Nuovo segmento: ${segment.phase} → ${segment.assignedTo}`,
    );
  }

  if (tickCount1 >= maxTicks1) {
    clearInterval(test1);
    log.info(
      `\n[T1] Completato — ${tickCount1} tick, fase finale: ${director1.getCurrentPhase()}, cicli: ${director1.getState().cycleCount}`,
    );

    // Avvia test 2 dopo una pausa
    setTimeout(runTest2, 500);
  }
}, TICK_INTERVAL_MS);

// ============================================================
// TEST 2: Transizioni con coda domande che triggera QNA
// ============================================================

function runTest2() {
  log.info('');
  log.info('========================================');
  log.info('TEST 2: Trigger QNA da coda domande');
  log.info('========================================');
  log.info('Simula coda che cresce durante PITCH fino a triggerare QNA');
  log.info('');

  const director2 = createShowDirector(hosts, phases);

  let simTime2 = Date.now();
  let tickCount2 = 0;
  const maxTicks2 = 200;

  // Simula una coda che cresce gradualmente
  let simulatedQueueSize = 0;
  let simulatedTopScore = 0;

  const test2 = setInterval(() => {
    tickCount2++;
    simTime2 += SIM_ADVANCE_MS;

    const currentPhase = director2.getCurrentPhase();

    // Durante PITCH o DEMO, la coda cresce
    if (currentPhase === 'PITCH' || currentPhase === 'DEMO') {
      if (tickCount2 % 10 === 0) {
        // ogni ~1 secondo reale
        simulatedQueueSize = Math.min(simulatedQueueSize + 1, 10);
        simulatedTopScore = Math.min(0.5 + simulatedQueueSize * 0.05, 0.95);
      }
    }

    // Dopo QNA, la coda si svuota
    if (currentPhase === 'QNA') {
      simulatedQueueSize = 0;
      simulatedTopScore = 0;
    }

    const queueInfo: QueueInfo = {
      size: simulatedQueueSize,
      topScore: simulatedTopScore,
      aboveThreshold: simulatedQueueSize, // semplificazione: tutte sopra soglia
    };

    const segment = director2.tick(simTime2, queueInfo);

    if (segment) {
      log.info(
        {
          phase: segment.phase,
          assignedTo: segment.assignedTo,
          queueSize: simulatedQueueSize,
          topScore: simulatedTopScore,
          segmentId: segment.id.slice(0, 8),
        },
        `[T2] Nuovo segmento: ${segment.phase} → ${segment.assignedTo} (coda: ${simulatedQueueSize} domande)`,
      );
    }

    if (tickCount2 >= maxTicks2) {
      clearInterval(test2);
      log.info(
        `\n[T2] Completato — ${tickCount2} tick, fase finale: ${director2.getCurrentPhase()}, cicli: ${director2.getState().cycleCount}`,
      );

      // Avvia test 3
      setTimeout(runTest3, 500);
    }
  }, TICK_INTERVAL_MS);
}

// ============================================================
// TEST 3: Transizione forzata (manuale)
// ============================================================

function runTest3() {
  log.info('');
  log.info('========================================');
  log.info('TEST 3: Transizione forzata (manuale)');
  log.info('========================================');
  log.info('');

  const director3 = createShowDirector(hosts, phases);

  log.info(`Fase iniziale: ${director3.getCurrentPhase()}`);

  // Forza transizione a OFFER
  const segment = director3.forceTransition('OFFER', Date.now());
  log.info(
    {
      phase: segment.phase,
      assignedTo: segment.assignedTo,
    },
    `Forzata transizione a: ${segment.phase}`,
  );

  log.info(`Fase dopo forzatura: ${director3.getCurrentPhase()}`);

  log.info('');
  log.info('========================================');
  log.info('TUTTI I TEST COMPLETATI');
  log.info('========================================');

  process.exit(0);
}
