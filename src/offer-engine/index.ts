import { createOfferEngineImpl } from './offer-engine.js';
import type { OfferEngine } from './types.js';

export type { OfferEngine, OfferEngineState, OfferAnalytics, UrgencyLevel, OfferTemplate } from './types.js';

export function createOfferEngine(): OfferEngine {
  return createOfferEngineImpl();
}
