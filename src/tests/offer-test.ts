import 'dotenv/config';
import { createChildLogger } from '../shared/logger.js';
import { createOfferEngine } from '../offer-engine/index.js';

const log = createChildLogger('offer-test');

async function runTest() {
  console.log('');
  console.log('╔══════════════════════════════════════════╗');
  console.log('║      OFFER ENGINE — TEST SIMULAZIONE     ║');
  console.log('╚══════════════════════════════════════════╝');
  console.log('');

  const engine = createOfferEngine();

  // ============================================================
  // TEST 1: Stato iniziale (inattivo)
  // ============================================================
  console.log('--- TEST 1: Stato iniziale ---');
  const initial = engine.getFullState();
  console.log(`  isActive: ${initial.isActive}`);
  console.log(`  urgencyLevel: ${initial.urgencyLevel}`);
  console.log(`  urgencyMessage: "${initial.urgencyMessage}"`);
  console.log('');

  if (initial.isActive) {
    console.error('  ❌ ERRORE: lo stato iniziale dovrebbe essere inattivo');
    process.exit(1);
  }
  console.log('  ✅ Stato iniziale corretto (inattivo)');
  console.log('');

  // ============================================================
  // TEST 2: Attivazione offerta
  // ============================================================
  console.log('--- TEST 2: Attivazione offerta ---');
  engine.activate({
    durationSec: 60,     // 60 secondi per test veloce
    totalSlots: 10,
  });

  const activated = engine.getFullState();
  console.log(`  isActive: ${activated.isActive}`);
  console.log(`  offerName: ${activated.offerName}`);
  console.log(`  totalSlots: ${activated.totalSlots}`);
  console.log(`  remainingSlots: ${activated.remainingSlots}`);
  console.log(`  timeRemainingSeconds: ${activated.timeRemainingSeconds}`);
  console.log(`  benefits: ${activated.benefits.join(', ')}`);
  console.log('');

  if (!activated.isActive || activated.remainingSlots !== 10) {
    console.error('  ❌ ERRORE: attivazione fallita');
    process.exit(1);
  }
  console.log('  ✅ Offerta attivata correttamente');
  console.log('');

  // ============================================================
  // TEST 3: Consumo slot
  // ============================================================
  console.log('--- TEST 3: Consumo slot ---');
  for (let i = 1; i <= 3; i++) {
    const result = engine.consumeSlot();
    engine.tick(Date.now());
    const state = engine.getFullState();
    console.log(`  Slot ${i}: consumed=${result}, remaining=${state.remainingSlots}, urgency=${state.urgencyLevel}`);
  }
  console.log('');

  const afterConsume = engine.getFullState();
  if (afterConsume.remainingSlots !== 7) {
    console.error(`  ❌ ERRORE: dovrebbero rimanere 7 slot, trovati ${afterConsume.remainingSlots}`);
    process.exit(1);
  }
  console.log('  ✅ Consumo slot corretto');
  console.log('');

  // ============================================================
  // TEST 4: Simulazione countdown (20 secondi accelerati)
  // ============================================================
  console.log('--- TEST 4: Simulazione countdown (20s) ---');
  console.log('  L\'offerta scadrà tra 60s. Simuliamo il passare del tempo...');
  console.log('');

  // Riattiva con 30 secondi per test veloce
  engine.deactivate();
  engine.activate({ durationSec: 30, totalSlots: 8 });

  const testDuration = 35; // secondi reali
  const startTime = Date.now();
  let lastSlotDec = 0;

  const interval = setInterval(() => {
    const elapsed = Math.round((Date.now() - startTime) / 1000);
    engine.tick(Date.now());

    // Simula un acquisto ogni 8 secondi
    if (elapsed - lastSlotDec >= 8 && engine.getFullState().isActive) {
      engine.consumeSlot();
      lastSlotDec = elapsed;
    }

    const state = engine.getFullState();
    const baseState = engine.getState();

    console.log(`  [${elapsed}s] active=${state.isActive} | time=${state.timeRemainingSeconds}s | slots=${state.remainingSlots}/${state.totalSlots} | urgency=${state.urgencyLevel}`);
    if (state.urgencyMessage) {
      console.log(`         → "${state.urgencyMessage}"`);
    }

    // Verifica compatibilità getState() base
    if (baseState.isActive !== state.isActive || baseState.remainingSlots !== state.remainingSlots) {
      console.error('  ❌ ERRORE: getState() e getFullState() non sono allineati');
      clearInterval(interval);
      process.exit(1);
    }

    if (elapsed >= testDuration) {
      clearInterval(interval);

      console.log('');

      // ============================================================
      // TEST 5: Analytics
      // ============================================================
      console.log('--- TEST 5: Analytics ---');
      const analytics = engine.getAnalytics();
      console.log(`  activationCount: ${analytics.activationCount}`);
      console.log(`  totalActiveSeconds: ${Math.round(analytics.totalActiveSeconds)}`);
      console.log(`  slotsConsumed: ${analytics.slotsConsumed}`);
      console.log(`  expiredCount: ${analytics.expiredCount}`);
      console.log(`  soldOutCount: ${analytics.soldOutCount}`);
      console.log('');

      if (analytics.activationCount < 2) {
        console.error('  ❌ ERRORE: activationCount dovrebbe essere >= 2');
        process.exit(1);
      }
      console.log('  ✅ Analytics corrette');
      console.log('');

      // ============================================================
      // TEST 6: Disattivazione e riattivazione
      // ============================================================
      console.log('--- TEST 6: Disattivazione e riattivazione ---');
      engine.deactivate();
      const deactivated = engine.getFullState();
      console.log(`  Dopo deactivate: isActive=${deactivated.isActive}, urgency=${deactivated.urgencyLevel}`);

      engine.activate();
      const reactivated = engine.getFullState();
      console.log(`  Dopo riattivazione: isActive=${reactivated.isActive}, slots=${reactivated.remainingSlots}, urgency=${reactivated.urgencyLevel}`);
      console.log('');

      if (!reactivated.isActive) {
        console.error('  ❌ ERRORE: riattivazione fallita');
        process.exit(1);
      }
      console.log('  ✅ Ciclo attivazione/disattivazione corretto');
      console.log('');

      // ============================================================
      // RIEPILOGO
      // ============================================================
      console.log('╔══════════════════════════════════════════╗');
      console.log('║            TUTTI I TEST PASSATI ✅       ║');
      console.log('╚══════════════════════════════════════════╝');
      console.log('');

      const finalAnalytics = engine.getAnalytics();
      console.log(`  Attivazioni totali: ${finalAnalytics.activationCount}`);
      console.log(`  Slot consumati totali: ${finalAnalytics.slotsConsumed}`);
      console.log(`  Tempo attivo totale: ${Math.round(finalAnalytics.totalActiveSeconds)}s`);
      console.log('');

      engine.deactivate();
      process.exit(0);
    }
  }, 1000); // tick ogni secondo
}

runTest().catch((error) => {
  console.error('Errore nel test:', error);
  process.exit(1);
});
