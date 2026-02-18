import { createChildLogger } from '../shared/logger.js';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import type { OfferState } from '../shared/types.js';
import type {
  OfferEngine,
  OfferEngineState,
  OfferTemplate,
  OffersConfig,
  OfferAnalytics,
  UrgencyLevel,
} from './types.js';

const log = createChildLogger('offer-engine');

// Carica config
function loadOffersConfig(): OffersConfig {
  const filePath = resolve(process.cwd(), 'config', 'offers.json');
  const raw = readFileSync(filePath, 'utf-8');
  return JSON.parse(raw) as OffersConfig;
}

// Calcola UrgencyLevel per il tempo
function calcTimeUrgency(timeRemainingSec: number | null, thresholdSec: number): UrgencyLevel {
  if (timeRemainingSec === null) return 'NONE';
  if (timeRemainingSec <= 0) return 'EXPIRED';
  if (timeRemainingSec <= thresholdSec / 3) return 'HIGH';      // es. < 1 min
  if (timeRemainingSec <= thresholdSec) return 'MEDIUM';         // es. < 3 min
  return 'LOW';
}

// Calcola UrgencyLevel per gli slot
function calcSlotsUrgency(remaining: number | null, threshold: number): UrgencyLevel {
  if (remaining === null) return 'NONE';
  if (remaining <= 0) return 'SOLD_OUT';
  if (remaining <= threshold / 2) return 'HIGH';                  // es. < 3
  if (remaining <= threshold) return 'MEDIUM';                    // es. < 5
  return 'LOW';
}

// Combina i due livelli di urgency → prendi il più alto
function combineUrgency(time: UrgencyLevel, slots: UrgencyLevel): UrgencyLevel {
  const order: UrgencyLevel[] = ['NONE', 'LOW', 'MEDIUM', 'HIGH', 'EXPIRED', 'SOLD_OUT'];
  const timeIdx = order.indexOf(time);
  const slotsIdx = order.indexOf(slots);
  return order[Math.max(timeIdx, slotsIdx)];
}

// Genera messaggio di urgency dal template
function buildUrgencyMessage(
  template: OfferTemplate,
  timeLevel: UrgencyLevel,
  slotsLevel: UrgencyLevel,
  timeRemainingSec: number | null,
  remainingSlots: number | null,
): string {
  const messages: string[] = [];

  // Messaggio tempo
  if (timeLevel === 'EXPIRED') {
    messages.push(template.urgencyMessages.expired);
  } else if (timeLevel === 'HIGH') {
    messages.push(template.urgencyMessages.timeHigh);
  } else if (timeLevel === 'MEDIUM' && timeRemainingSec !== null) {
    const mins = Math.ceil(timeRemainingSec / 60);
    messages.push(template.urgencyMessages.timeMedium.replace('{minutes}', String(mins)));
  } else if (timeLevel === 'LOW' && timeRemainingSec !== null) {
    const mins = Math.ceil(timeRemainingSec / 60);
    messages.push(template.urgencyMessages.timeLow.replace('{minutes}', String(mins)));
  }

  // Messaggio slot
  if (slotsLevel === 'SOLD_OUT') {
    messages.push(template.urgencyMessages.soldOut);
  } else if (slotsLevel === 'HIGH' && remainingSlots !== null) {
    messages.push(template.urgencyMessages.slotsHigh.replace('{slots}', String(remainingSlots)));
  } else if (slotsLevel === 'MEDIUM' && remainingSlots !== null) {
    messages.push(template.urgencyMessages.slotsMedium.replace('{slots}', String(remainingSlots)));
  } else if (slotsLevel === 'LOW' && remainingSlots !== null) {
    messages.push(template.urgencyMessages.slotsLow.replace('{slots}', String(remainingSlots)));
  }

  return messages.join(' ');
}

export function createOfferEngineImpl(): OfferEngine {
  const config = loadOffersConfig();
  const template = config.defaultOffer;

  // Leggi env
  const defaultDuration = parseInt(process.env.OFFER_DEFAULT_DURATION_SEC || String(template.durationSec), 10);
  const defaultSlots = parseInt(process.env.OFFER_DEFAULT_SLOTS || String(template.totalSlots), 10);
  const urgencyThresholdTime = parseInt(process.env.OFFER_URGENCY_THRESHOLD_TIME_SEC || '180', 10);
  const urgencyThresholdSlots = parseInt(process.env.OFFER_URGENCY_THRESHOLD_SLOTS || '5', 10);

  // Stato interno
  let isActive = false;
  let activatedAt: number | null = null;
  let expiresAt: number | null = null;
  let totalSlots: number | null = null;
  let remainingSlots: number | null = null;
  let ctaUrl = template.ctaUrl;
  let ctaText = template.ctaText;
  let urgencyTimeLevel: UrgencyLevel = 'NONE';
  let urgencySlotsLevel: UrgencyLevel = 'NONE';
  let urgencyLevel: UrgencyLevel = 'NONE';
  let urgencyMessage = '';
  let timeRemainingSec: number | null = null;

  // Analytics
  const analytics: OfferAnalytics = {
    activationCount: 0,
    totalActiveSeconds: 0,
    slotsConsumed: 0,
    expiredCount: 0,
    soldOutCount: 0,
  };

  let lastTickTime: number | null = null;

  function activate(overrides?: Partial<Pick<OfferTemplate, 'durationSec' | 'totalSlots' | 'ctaUrl' | 'ctaText'>>): void {
    const now = Date.now();
    const duration = overrides?.durationSec ?? defaultDuration;
    const slots = overrides?.totalSlots ?? defaultSlots;

    isActive = true;
    activatedAt = now;
    expiresAt = duration > 0 ? now + duration * 1000 : null;
    totalSlots = slots > 0 ? slots : null;
    remainingSlots = slots > 0 ? slots : null;
    ctaUrl = overrides?.ctaUrl ?? template.ctaUrl;
    ctaText = overrides?.ctaText ?? template.ctaText;
    urgencyTimeLevel = 'LOW';
    urgencySlotsLevel = slots > 0 ? 'LOW' : 'NONE';
    urgencyLevel = 'LOW';
    urgencyMessage = '';
    timeRemainingSec = duration > 0 ? duration : null;
    lastTickTime = now;

    analytics.activationCount++;

    log.info({
      offerName: template.name,
      durationSec: duration,
      totalSlots: slots,
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : 'no-expiry',
    }, 'Offerta attivata');
  }

  function deactivate(): void {
    if (isActive && activatedAt) {
      const activeSeconds = Math.round((Date.now() - activatedAt) / 1000);
      analytics.totalActiveSeconds += activeSeconds;
      log.info({ activeSeconds, slotsConsumed: totalSlots && remainingSlots !== null ? (totalSlots - remainingSlots) : 0 }, 'Offerta disattivata');
    }

    isActive = false;
    activatedAt = null;
    expiresAt = null;
    remainingSlots = null;
    urgencyTimeLevel = 'NONE';
    urgencySlotsLevel = 'NONE';
    urgencyLevel = 'NONE';
    urgencyMessage = '';
    timeRemainingSec = null;
  }

  function consumeSlot(count: number = 1): boolean {
    if (!isActive || remainingSlots === null) return false;
    if (remainingSlots <= 0) return false;

    remainingSlots = Math.max(0, remainingSlots - count);
    analytics.slotsConsumed += count;

    log.info({ remainingSlots, consumed: count }, 'Slot consumato');

    // Check sold out
    if (remainingSlots <= 0) {
      analytics.soldOutCount++;
      log.info('Offerta sold out!');
    }

    return true;
  }

  function tick(now: number): void {
    if (!isActive) return;

    // Accumula tempo attivo per analytics
    if (lastTickTime) {
      const delta = (now - lastTickTime) / 1000;
      analytics.totalActiveSeconds += delta;
    }
    lastTickTime = now;

    // Calcola tempo rimanente
    if (expiresAt) {
      timeRemainingSec = Math.max(0, Math.round((expiresAt - now) / 1000));

      // Scaduta?
      if (timeRemainingSec <= 0) {
        analytics.expiredCount++;
        log.info('Offerta scaduta per timeout');
        isActive = false;
        urgencyTimeLevel = 'EXPIRED';
        urgencyLevel = 'EXPIRED';
        urgencyMessage = template.urgencyMessages.expired;
        return;
      }
    }

    // Sold out?
    if (remainingSlots !== null && remainingSlots <= 0) {
      isActive = false;
      urgencySlotsLevel = 'SOLD_OUT';
      urgencyLevel = 'SOLD_OUT';
      urgencyMessage = template.urgencyMessages.soldOut;
      return;
    }

    // Aggiorna urgency levels
    urgencyTimeLevel = calcTimeUrgency(timeRemainingSec, urgencyThresholdTime);
    urgencySlotsLevel = calcSlotsUrgency(remainingSlots, urgencyThresholdSlots);
    urgencyLevel = combineUrgency(urgencyTimeLevel, urgencySlotsLevel);

    // Aggiorna messaggio
    urgencyMessage = buildUrgencyMessage(
      template,
      urgencyTimeLevel,
      urgencySlotsLevel,
      timeRemainingSec,
      remainingSlots,
    );
  }

  function getState(): OfferState {
    return {
      isActive,
      expiresAt,
      remainingSlots,
      ctaUrl,
      ctaText,
    };
  }

  function getFullState(): OfferEngineState {
    return {
      isActive,
      expiresAt,
      remainingSlots,
      ctaUrl,
      ctaText,
      offerName: template.name,
      totalSlots,
      activatedAt,
      urgencyLevel,
      urgencyTimeLevel,
      urgencySlotsLevel,
      urgencyMessage,
      timeRemainingSeconds: timeRemainingSec,
      benefits: template.benefits,
    };
  }

  function getUrgencyMessage(): string {
    return urgencyMessage;
  }

  function getAnalytics(): OfferAnalytics {
    return { ...analytics };
  }

  function resetAnalytics(): void {
    analytics.activationCount = 0;
    analytics.totalActiveSeconds = 0;
    analytics.slotsConsumed = 0;
    analytics.expiredCount = 0;
    analytics.soldOutCount = 0;
  }

  log.info({ offerName: template.name, defaultDuration, defaultSlots }, 'OfferEngine inizializzato');

  return {
    getState,
    getFullState,
    activate,
    deactivate,
    consumeSlot,
    tick,
    getAnalytics,
    resetAnalytics,
    getUrgencyMessage,
  };
}
