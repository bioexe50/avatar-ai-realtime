export type { OfferState, ProductInfo } from '../shared/types.js';

// Livello di urgenza per guidare il tono del LLM
export type UrgencyLevel = 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'EXPIRED' | 'SOLD_OUT';

// Template offerta dal config
export interface OfferTemplate {
  name: string;
  description: string;
  durationSec: number;
  totalSlots: number;
  ctaUrl: string;
  ctaText: string;
  benefits: string[];
  urgencyMessages: {
    timeHigh: string;
    timeMedium: string;
    timeLow: string;
    slotsHigh: string;
    slotsMedium: string;
    slotsLow: string;
    expired: string;
    soldOut: string;
  };
}

// Config file
export interface OffersConfig {
  defaultOffer: OfferTemplate;
}

// Stato esteso dell'offerta (superset di OfferState per uso interno)
export interface OfferEngineState {
  // Campi base (compatibili con OfferState)
  isActive: boolean;
  expiresAt: number | null;
  remainingSlots: number | null;
  ctaUrl: string;
  ctaText: string;

  // Campi estesi
  offerName: string;
  totalSlots: number | null;
  activatedAt: number | null;
  urgencyLevel: UrgencyLevel;
  urgencyTimeLevel: UrgencyLevel;
  urgencySlotsLevel: UrgencyLevel;
  urgencyMessage: string;            // messaggio contestuale per il LLM
  timeRemainingSeconds: number | null;
  benefits: string[];
}

// Analytics
export interface OfferAnalytics {
  activationCount: number;           // quante volte l'offerta è stata attivata
  totalActiveSeconds: number;        // durata totale in cui l'offerta è stata attiva
  slotsConsumed: number;             // posti consumati totali
  expiredCount: number;              // quante volte è scaduta per tempo
  soldOutCount: number;              // quante volte è andata sold out
}

// Interfaccia pubblica dell'engine
export interface OfferEngine {
  // Compatibilità con uso esistente
  getState(): import('../shared/types.js').OfferState;

  // Stato esteso
  getFullState(): OfferEngineState;

  // Controllo offerta
  activate(overrides?: Partial<Pick<OfferTemplate, 'durationSec' | 'totalSlots' | 'ctaUrl' | 'ctaText'>>): void;
  deactivate(): void;

  // Simulazione acquisti
  consumeSlot(count?: number): boolean;  // ritorna false se non ci sono slot

  // Tick — aggiorna timer e urgency (chiamato dal loop principale)
  tick(now: number): void;

  // Analytics
  getAnalytics(): OfferAnalytics;
  resetAnalytics(): void;

  // Urgency (per il LLM)
  getUrgencyMessage(): string;
}
